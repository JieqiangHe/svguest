// EdgeOne Pages streaming relay for SVG Chat (GPL-3.0-or-later)
const chatHosts=new Set([
  'open.bigmodel.cn','api.z.ai','api.kimi.com','api.kimi.ai','api.moonshot.cn','api.moonshot.ai',
  'dashscope.aliyuncs.com','dashscope-intl.aliyuncs.com','dashscope-us.aliyuncs.com','cn-hongkong.dashscope.aliyuncs.com',
  'coding.dashscope.aliyuncs.com','token-plan.cn-beijing.maas.aliyuncs.com','token-plan.maas.qianwenaiapi.com',
  'token-plan.maas.qwencloudapi.com','api.minimax.cn','api.minimax.io','api.minimaxi.com'
]);
const chatWorkspace=/^[a-z0-9-]{1,63}\.(cn-beijing|ap-southeast-1|us-east-1|eu-central-1|ap-northeast-1|cn-hongkong)\.maas\.aliyuncs\.com$/i;
const chatPaths=new Map([
  ['api.deepseek.com',/^\/(?:v1\/)?chat\/completions$/],
  ['api.anthropic.com',/^\/v1\/messages$/],
  ['api.openai.com',/^\/v1\/(?:responses|chat\/completions)$/],
  ['openrouter.ai',/^\/api\/v1\/chat\/completions$/],
  ['generativelanguage.googleapis.com',/^\/v1beta\/models\/[\w.-]+:(?:generateContent|streamGenerateContent)$/]
]);
function canRelayChat(url){
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash){
    return false;
  }
  const gemini=url.hostname==='generativelanguage.googleapis.com';
  if(url.search&&!(gemini&&url.pathname.endsWith(':streamGenerateContent')&&url.search==='?alt=sse')){
    return false;
  }
  const path=chatPaths.get(url.hostname);
  if(path){
    return path.test(url.pathname);
  }
  return (chatHosts.has(url.hostname)||chatWorkspace.test(url.hostname))&&
    /^\/(?:[A-Za-z0-9_-]+\/)*chat\/completions$/.test(url.pathname);
}

// Only browser requests from approved origins can reach the fixed set of upstream chat endpoints.
export async function onRequest({request,env={}}){
  const origin=request.headers.get('Origin');
  const origins=['https://www.svguest.online','https://svguest.online','https://jieqianghe.github.io'];
  const extra=(env.AI_PROXY_ALLOWED_ORIGINS||'').split(',').map(x=>x.trim()).filter(x=>/^https?:\/\//.test(x));
  const headers=new Headers({'Cache-Control':'no-store','Vary':'Origin','Content-Type':'application/json'});
  const fail=(status,message)=>new Response(JSON.stringify({error:{message}}),{status,headers});
  if(!origins.includes(origin)&&!extra.includes(origin)&&!/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin)){
    return fail(403,'Origin not allowed');
  }
  headers.set('Access-Control-Allow-Origin',origin);
  headers.set('Access-Control-Allow-Methods','POST, OPTIONS');
  headers.set('Access-Control-Allow-Headers','Content-Type, Authorization, X-Target-URL, x-api-key, anthropic-version, anthropic-dangerous-direct-browser-access, x-goog-api-key');
  if(request.method==='OPTIONS'){
    return new Response(null,{status:204,headers});
  }
  if(request.method!=='POST'){
    return fail(405,'POST required');
  }
  let url;
  try{
    url=new URL(request.headers.get('X-Target-URL'));
  }catch{
    return fail(403,'Invalid target');
  }
  if(!canRelayChat(url)){
    return fail(403,'Target not allowed');
  }
  const claude=url.hostname==='api.anthropic.com';
  const gemini=url.hostname==='generativelanguage.googleapis.com';
  const key=claude?'x-api-key':gemini?'x-goog-api-key':'Authorization';
  const auth=request.headers.get(key);
  if(!auth||!(claude||gemini)&&!/^Bearer \S+$/i.test(auth)){
    return fail(401,'Provider credentials required');
  }
  const forward={'Content-Type':'application/json',[key]:auth,'User-Agent':'svguest (+https://www.svguest.online)'};
  if(claude){
    for(const k of ['anthropic-version','anthropic-dangerous-direct-browser-access']){
      const value=request.headers.get(k);
      if(value){
        forward[k]=value;
      }
    }
  }
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||'')){
    return fail(415,'JSON required');
  }
  try{
    const upstream=await fetch(url.href,{
      method:'POST',redirect:'manual',body:request.body,
      headers:forward
    });
    if(upstream.status>=300&&upstream.status<400){
      return fail(502,'Unexpected upstream redirect');
    }
    headers.set('Content-Type',upstream.headers.get('Content-Type')||'text/event-stream');
    headers.set('X-Content-Type-Options','nosniff');
    return new Response(upstream.body,{status:upstream.status,headers});
  }catch{
    return fail(502,'Provider unavailable');
  }
}
