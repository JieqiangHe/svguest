// Private SVG Chat endpoint on the svguest production site (GPL-3.0-or-later).
// In EdgeOne set TESTAPI_KEY (upstream secret) and TESTAPI_PUBLIC_KEY (from app.html#testapi).
// Only the paired browser signs requests. Never accept a client-supplied upstream, key or model.
const endpoint='https://api.aicodemirror.net/v1/responses';
const sites=new Set(['https://www.svguest.online','https://svguest.online']);
const maxBytes=12*1024*1024;
const responseHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};

function fail(status,message){
  return new Response(JSON.stringify({error:{message}}),{
    status,headers:{...responseHeaders,'Content-Type':'application/json'}
  });
}

function decode(value){
  return Uint8Array.from(atob(value),c=>c.charCodeAt(0));
}

async function readBody(request){
  if(!request.body||Number(request.headers.get('Content-Length'))>maxBytes){
    return null;
  }
  const reader=request.body.getReader();
  const chunks=[];
  let size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>maxBytes){
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  }finally{
    reader.releaseLock();
  }
  const bytes=new Uint8Array(size);
  let offset=0;
  for(const chunk of chunks){
    bytes.set(chunk,offset);
    offset+=chunk.byteLength;
  }
  return bytes;
}

async function verify(publicKey,signature,bytes){
  const algorithm={name:'ECDSA',namedCurve:'P-256'};
  const key=await crypto.subtle.importKey('raw',decode(publicKey),algorithm,false,['verify']);
  return crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,decode(signature),bytes);
}

function responseBody(body){
  if(body?.model!=='gpt-6.3-astra'||!Array.isArray(body.input)||!body.input.length)return null;
  const data={
    model:body.model,stream:true,store:false,input:body.input,
    instructions:typeof body.instructions==='string'?body.instructions:'',
    reasoning:{effort:'high'},max_output_tokens:128000
  };
  if(Number.isSafeInteger(body.max_output_tokens)){
    data.max_output_tokens=Math.max(16,Math.min(body.max_output_tokens,data.max_output_tokens));
  }
  if(body.reasoning?.summary==='auto')data.reasoning.summary='auto';
  if(body.tools){
    if(!Array.isArray(body.tools)||body.tools.some(tool=>tool?.type!=='function'))return null;
    data.tools=body.tools;
    data.include=['reasoning.encrypted_content'];
  }
  return data;
}

async function forward(body,key){
  try{
    const res=await fetch(endpoint,{
      method:'POST',redirect:'manual',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+key,'Accept':'text/event-stream'},
      body:JSON.stringify(body)
    });
    if(!res.ok||!/^text\/event-stream\b/i.test(res.headers.get('Content-Type')||'')||!res.body){
      // Provider errors can include credentials or excerpts of the request.
      const status=[400,413,429].includes(res.status)?res.status:502;
      return fail(status,'Upstream request failed ('+res.status+').');
    }
    return new Response(res.body,{headers:{...responseHeaders,'Content-Type':'text/event-stream'}});
  }catch{
    return fail(502,'Upstream unavailable.');
  }
}

export async function onRequest({request,env={}}){
  const site=new URL(request.url).origin;
  if(!sites.has(site)||request.headers.get('Origin')!==site)return fail(403,'Origin denied.');
  if(request.method!=='POST')return fail(405,'POST required.');
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||'')){
    return fail(415,'JSON required.');
  }
  const key=env.TESTAPI_KEY?.trim();
  const publicKey=env.TESTAPI_PUBLIC_KEY?.trim();
  if(!key||!publicKey||publicKey===key)return fail(503,'Private access is not configured.');
  const signature=request.headers.get('X-Testapi-Signature')||'';
  if(!/^[A-Za-z0-9+/]{86}==$/.test(signature))return fail(401,'Browser signature required.');
  let message;
  try{
    const bytes=await readBody(request);
    if(!bytes)return fail(413,'Invalid request size.');
    if(!await verify(publicKey,signature,bytes))return fail(401,'Browser not paired.');
    message=JSON.parse(new TextDecoder().decode(bytes));
  }catch{
    return fail(400,'Invalid signing key or request.');
  }
  if(!Number.isSafeInteger(message?.at)||Math.abs(Date.now()-message.at)>60_000){
    return fail(401,'Signature expired.');
  }
  // An access check must never consume model credit.
  if(message.request===null)return new Response(null,{status:204,headers:responseHeaders});
  const body=responseBody(message.request);
  if(!body)return fail(400,'Expected an Astra request.');
  return forward(body,key);
}
