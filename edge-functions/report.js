/* EdgeOne Pages Edge Function: https://www.svguest.online/report (GPL-3.0-or-later)
 * Receives compact user feedback (bug reports, feature requests, screenshots, and
 * optional environment diagnostics) from svguest (web, GitHub Pages, local file://,
 * or TBtools-II plugin) and creates a formatted GitHub Issue on JieqiangHe/svguest.
 *
 * Screenshot hosting (zero extra cloud services):
 *   Compressed PNG/JPEG/WebP screenshots are committed via GitHub Contents API to a
 *   dedicated lightweight repo (default: JieqiangHe/svguest-feedback-assets) and
 *   embedded directly in the Issue Markdown so they render inline.
 *
 * EdgeOne Pages Environment Variables:
 *   GITHUB_REPORT_TOKEN    (required, secret)
 *     Fine-grained GitHub PAT with ONLY:
 *       - JieqiangHe/svguest                 -> Issues: Read and write
 *       - JieqiangHe/svguest-feedback-assets -> Contents: Read and write
 *   GITHUB_REPORT_REPO     (optional) default: JieqiangHe/svguest
 *   GITHUB_ASSETS_REPO     (optional) default: JieqiangHe/svguest-feedback-assets
 *   GITHUB_ASSETS_BRANCH   (optional) default: main
 *   GITHUB_ASSETS_PRIVATE  (optional) set "1" if GITHUB_ASSETS_REPO is private
 *   REPORT_ALLOWED_ORIGINS (optional) comma-separated extra CORS origins
 */

export const REPORT_TYPES = ['bug', 'feature', 'other'];
export const IMAGE_SOURCES = new Set(['paste', 'file', 'canvas', 'screen']);

const DEFAULT_ALLOWED_ORIGINS = [
  'https://www.svguest.online',
  'https://svguest.online',
  'https://jieqianghe.github.io'
];

const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const BRANCH_RE = /^[A-Za-z0-9_./-]{1,80}$/;
const MENTION_RE = /(^|[^a-zA-Z0-9_`])@([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?)/g;
const DATA_URL_RE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/;

export const MAX_BODY_BYTES = 1800 * 1024;
export const MAX_IMAGES = 3;
export const MAX_IMAGE_BYTES = 450 * 1024;
export const MAX_TOTAL_IMAGE_BYTES = 1200 * 1024;
const MAX_TITLE_CHARS = 96;
const MAX_MESSAGE_CHARS = 4000;
const MAX_ERROR_EVENTS = 25;
const MAX_LOG_JSON_CHARS = 4500;
const MIN_DWELL_MS = 1200;

function stripControls(str) {
  return String(str || '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
}

export function sanitizeInline(str, maxLen = 120) {
  return stripControls(str).replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function sanitizeMarkdown(str, maxLen = MAX_MESSAGE_CHARS) {
  const cleaned = stripControls(str).trim().slice(0, maxLen);
  if (!cleaned) return '';
  return cleaned
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(MENTION_RE, '$1`@$2`');
}

export function safeCodeBlock(text, maxLen = MAX_LOG_JSON_CHARS) {
  return stripControls(text).slice(0, maxLen).replace(/`{3,}/g, '` ` `');
}

export function extractTitle(message, explicitTitle) {
  const manual = sanitizeInline(explicitTitle, MAX_TITLE_CHARS);
  if (manual.length >= 2) return manual;
  const lines = stripControls(message).split('\n').map(s => s.trim()).filter(Boolean);
  const first = lines[0] || '';
  const cleaned = first
    .replace(/^#+\s*/, '')
    .replace(/^[-*•]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Screenshot report';
  if (cleaned.length <= 72) return cleaned;
  const cut = cleaned.slice(0, 72);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace >= 42) return cut.slice(0, lastSpace).trim();
  return cut.trim();
}

export function decodeBase64Bytes(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  if (!clean || clean.length % 4 === 1) return null;
  try {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return { bytes: out, base64: clean };
  } catch (_) {
    return null;
  }
}

export function detectImageType(bytes) {
  if (!bytes || bytes.length < 12) return null;
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

export function sanitizeDiagnostics(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};

  if (raw.env && typeof raw.env === 'object' && !Array.isArray(raw.env)) {
    const e = raw.env;
    const rt = e.runtime === 'tbtools' || e.runtime === 'file' ? e.runtime : 'web';
    out.env = {
      version: sanitizeInline(e.version, 24),
      runtime: rt,
      host: sanitizeInline(e.host, 80),
      theme: e.theme === 'dark' ? 'dark' : 'light',
      lang: e.lang === 'zh' ? 'zh' : 'en',
      viewport: sanitizeInline(e.viewport, 32),
      dpr: typeof e.dpr === 'number' && Number.isFinite(e.dpr) ? Math.round(e.dpr * 100) / 100 : undefined,
      online: typeof e.online === 'boolean' ? e.online : undefined,
      ua: sanitizeInline(e.ua, 200)
    };
    for (const k of Object.keys(out.env)) {
      if (out.env[k] === undefined || out.env[k] === '') delete out.env[k];
    }
  }

  if (raw.state && typeof raw.state === 'object' && !Array.isArray(raw.state)) {
    const st = raw.state;
    out.state = {
      tabs: typeof st.tabs === 'number' && Number.isFinite(st.tabs) ? Math.max(0, Math.floor(st.tabs)) : undefined,
      objects: typeof st.objects === 'number' && Number.isFinite(st.objects) ? Math.max(0, Math.floor(st.objects)) : undefined,
      selected: typeof st.selected === 'number' && Number.isFinite(st.selected) ? Math.max(0, Math.floor(st.selected)) : undefined,
      tool: sanitizeInline(st.tool, 24),
      split: typeof st.split === 'boolean' ? st.split : undefined
    };
    for (const k of Object.keys(out.state)) {
      if (out.state[k] === undefined || out.state[k] === '') delete out.state[k];
    }
  }

  if (Array.isArray(raw.errors)) {
    out.errors = raw.errors.slice(-MAX_ERROR_EVENTS).map(ev => {
      if (!ev || typeof ev !== 'object') return null;
      const clean = {
        t: sanitizeInline(ev.t, 16),
        kind: sanitizeInline(ev.kind, 24),
        msg: sanitizeInline(ev.msg, 220)
      };
      return clean.msg ? clean : null;
    }).filter(Boolean);
    if (!out.errors.length) delete out.errors;
  }

  if (!out.env && !out.state && !out.errors) return null;
  return out;
}

export function validateAndBuildPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, status: 400, code: 'INVALID_JSON', message: 'Expected a JSON object.' };
  }

  if (payload.website && String(payload.website).trim() !== '') {
    return { ok: false, status: 400, code: 'SPAM_REJECTED', message: 'Submission rejected.' };
  }

  if (typeof payload.openedMs === 'number' && Number.isFinite(payload.openedMs) && payload.openedMs < MIN_DWELL_MS) {
    return { ok: false, status: 429, code: 'TOO_FAST', message: 'Please take a moment to review your feedback before sending.' };
  }

  const type = String(payload.type || '').trim();
  if (!REPORT_TYPES.includes(type)) {
    return { ok: false, status: 400, code: 'INVALID_TYPE', message: `Unsupported feedback type "${type}".` };
  }

  const rawImages = Array.isArray(payload.images) ? payload.images : [];
  if (rawImages.length > MAX_IMAGES) {
    return { ok: false, status: 400, code: 'TOO_MANY_IMAGES', message: `At most ${MAX_IMAGES} screenshots can be attached.` };
  }

  const images = [];
  let totalImageBytes = 0;
  for (let i = 0; i < rawImages.length; i++) {
    const item = rawImages[i];
    if (!item || typeof item !== 'object' || typeof item.dataUrl !== 'string') {
      return { ok: false, status: 400, code: 'INVALID_IMAGE', message: `Screenshot #${i + 1} is invalid.` };
    }
    const m = item.dataUrl.match(DATA_URL_RE);
    if (!m) {
      return { ok: false, status: 400, code: 'INVALID_IMAGE', message: `Screenshot #${i + 1} must be a PNG, JPEG or WebP image.` };
    }
    const decoded = decodeBase64Bytes(m[2]);
    if (!decoded || decoded.bytes.byteLength === 0) {
      return { ok: false, status: 400, code: 'INVALID_IMAGE', message: `Screenshot #${i + 1} could not be decoded.` };
    }
    if (decoded.bytes.byteLength > MAX_IMAGE_BYTES) {
      return { ok: false, status: 413, code: 'IMAGE_TOO_LARGE', message: `Screenshot #${i + 1} exceeds the 450 KB limit.` };
    }
    const sig = detectImageType(decoded.bytes);
    if (!sig) {
      return { ok: false, status: 400, code: 'INVALID_IMAGE', message: `Screenshot #${i + 1} has an unrecognized image format.` };
    }
    totalImageBytes += decoded.bytes.byteLength;
    if (totalImageBytes > MAX_TOTAL_IMAGE_BYTES) {
      return { ok: false, status: 413, code: 'IMAGE_TOO_LARGE', message: 'Combined screenshots exceed the 1.2 MB limit.' };
    }
    const source = IMAGE_SOURCES.has(item.source) ? item.source : 'file';
    const width = typeof item.width === 'number' && Number.isFinite(item.width) ? Math.max(1, Math.min(8000, Math.round(item.width))) : 0;
    const height = typeof item.height === 'number' && Number.isFinite(item.height) ? Math.max(1, Math.min(8000, Math.round(item.height))) : 0;
    images.push({
      base64: decoded.base64,
      bytes: decoded.bytes.byteLength,
      ext: sig.ext,
      mime: sig.mime,
      source,
      width,
      height
    });
  }

  const rawMessage = stripControls(payload.message).trim();
  const message = sanitizeMarkdown(rawMessage, MAX_MESSAGE_CHARS);
  const minChars = images.length > 0 ? 2 : 4;
  if (rawMessage.length < minChars) {
    return {
      ok: false,
      status: 400,
      code: 'MISSING_MESSAGE',
      message: 'Please write a short description before sending.'
    };
  }

  const includeDiagnostics = Boolean(payload.includeDiagnostics);
  const diagnostics = includeDiagnostics ? sanitizeDiagnostics(payload.diagnostics) : null;

  const prefixMap = {
    bug: '[Bug]',
    feature: '[Feature]',
    other: '[Feedback]'
  };
  const labelMap = {
    bug: 'bug',
    feature: 'enhancement',
    other: 'feedback'
  };
  const titleCore = extractTitle(rawMessage, payload.title);
  const title = `${prefixMap[type]} ${titleCore}`.slice(0, 140);
  const labels = ['user-report', labelMap[type]];

  return {
    ok: true,
    type,
    title,
    labels,
    message,
    images,
    diagnostics
  };
}

export function buildIssueBody(parsed, uploadedImages = []) {
  const typeLabel = {
    bug: 'Bug report',
    feature: 'Feature request',
    other: 'General feedback'
  }[parsed.type] || parsed.type;

  const lines = [
    '### Description',
    '',
    parsed.message
  ];

  if (uploadedImages.length) {
    const srcName = {
      canvas: 'Canvas snapshot',
      screen: 'App screenshot',
      paste: 'Pasted screenshot',
      file: 'Attached image'
    };
    lines.push('', '### Screenshots', '');
    uploadedImages.forEach((img, idx) => {
      const tag = srcName[img.source] || 'Screenshot';
      const dim = img.width && img.height ? ` (${img.width}x${img.height})` : '';
      lines.push(`![Screenshot ${idx + 1} - ${tag}${dim}](${img.url})`);
    });
  }

  const rows = [['Type', `\`${parsed.type}\` — ${typeLabel}`]];
  if (parsed.diagnostics && parsed.diagnostics.env) {
    const e = parsed.diagnostics.env;
    if (e.version) rows.push(['Version', `\`${e.version}\``]);
    if (e.runtime) {
      const hostBit = e.host ? ` (\`${e.host}\`)` : '';
      rows.push(['Runtime', `\`${e.runtime}\`${hostBit}`]);
    }
    if (e.theme || e.lang) {
      const uiBits = [e.theme, e.lang].filter(Boolean).join(' · ');
      rows.push(['Interface', uiBits]);
    }
  }
  if (uploadedImages.length) {
    rows.push(['Screenshots', String(uploadedImages.length)]);
  }

  lines.push(
    '',
    '### Context',
    '',
    '| Field | Value |',
    '|---|---|',
    ...rows.map(([k, v]) => `| ${k} | ${String(v).replace(/\|/g, '\\|')} |`)
  );

  if (parsed.diagnostics) {
    const errCount = Array.isArray(parsed.diagnostics.errors) ? parsed.diagnostics.errors.length : 0;
    const summary = errCount
      ? `Environment & diagnostics (${errCount} error${errCount === 1 ? '' : 's'})`
      : 'Environment & diagnostics';
    const jsonStr = safeCodeBlock(JSON.stringify(parsed.diagnostics, null, 2), MAX_LOG_JSON_CHARS);
    lines.push(
      '',
      '<details>',
      `<summary>${summary}</summary>`,
      '',
      '```json',
      jsonStr,
      '```',
      '',
      '</details>'
    );
  }

  lines.push('', '---', '_Submitted via the in-app svguest feedback reporter._');
  return lines.join('\n');
}

function randomHex(bytesLen = 6) {
  const arr = new Uint8Array(bytesLen);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}

function makeAssetPath(ext, nowMs) {
  const d = new Date(nowMs);
  const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  const stamp = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}-${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}${String(d.getUTCSeconds()).padStart(2, '0')}`;
  return `screenshots/${ym}/${stamp}-${randomHex(6)}.${ext}`;
}

function parseAllowedOrigins(env, reqUrl) {
  const set = new Set(DEFAULT_ALLOWED_ORIGINS);
  if (env && env.REPORT_ALLOWED_ORIGINS) {
    for (const part of String(env.REPORT_ALLOWED_ORIGINS).split(',')) {
      const o = part.trim().replace(/\/+$/, '');
      if (o) set.add(o);
    }
  }
  if (reqUrl && (reqUrl.hostname === 'localhost' || reqUrl.hostname === '127.0.0.1')) {
    set.add(reqUrl.origin);
  }
  return set;
}

function isLocalOrigin(origin) {
  return /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(origin);
}

function reportCors(request, env) {
  const reqUrl = new URL(request.url);
  const allowedOrigins = parseAllowedOrigins(env, reqUrl);
  const origin = (request.headers.get('origin') || '').replace(/\/+$/, '');
  const isNullOrigin = origin === 'null';
  const originAllowed = !origin || isNullOrigin || allowedOrigins.has(origin) || origin === reqUrl.origin || isLocalOrigin(origin);
  const allowOriginHeader = !origin ? '' : (isNullOrigin ? 'null' : (originAllowed ? origin : ''));
  const cors = corsHeaders(allowOriginHeader);
  return { originAllowed, cors };
}

function corsHeaders(allowOriginValue) {
  const h = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
  if (allowOriginValue) h['Access-Control-Allow-Origin'] = allowOriginValue;
  return h;
}

function jsonResponse(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: Object.assign(
      {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      },
      extraHeaders
    )
  });
}

function getClientIp(request) {
  const eoIp = request && request.eo && request.eo.ip;
  if (eoIp) return String(eoIp).trim();
  const headers = request.headers;
  const direct = headers.get('eo-connecting-ip')
    || headers.get('cf-connecting-ip')
    || headers.get('x-real-ip');
  if (direct) return direct.trim();
  const xff = headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return 'unknown';
}

export function createReportHandler(options = {}) {
  const fetchImpl = options.fetch || globalThis.fetch;
  const nowImpl = options.now || (() => Date.now());
  const rateLimitMax = Number.isFinite(options.rateLimitMax) ? options.rateLimitMax : 5;
  const rateLimitWindowMs = Number.isFinite(options.rateLimitWindowMs) ? options.rateLimitWindowMs : 10 * 60 * 1000;
  const ipBuckets = new Map();

  function checkRateLimit(ip) {
    if (rateLimitMax <= 0) return { ok: true };
    const now = nowImpl();
    const cutoff = now - rateLimitWindowMs;
    if (ipBuckets.size > 1000) {
      for (const [k, list] of ipBuckets) {
        const kept = list.filter(t => t > cutoff);
        if (kept.length) ipBuckets.set(k, kept);
        else ipBuckets.delete(k);
      }
    }
    const prev = (ipBuckets.get(ip) || []).filter(t => t > cutoff);
    if (prev.length >= rateLimitMax) {
      const oldest = prev[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + rateLimitWindowMs - now) / 1000));
      ipBuckets.set(ip, prev);
      return { ok: false, retryAfterSec };
    }
    prev.push(now);
    ipBuckets.set(ip, prev);
    return { ok: true };
  }

  async function uploadImageToGitHub({ fetchImpl: doFetch, token, assetsRepo, branch, isPrivate, image, index, nowMs }) {
    const path = makeAssetPath(image.ext, nowMs);
    const apiUrl = `https://api.github.com/repos/${assetsRepo}/contents/${path}`;
    let res;
    try {
      res = await doFetch(apiUrl, {
        method: 'PUT',
        signal: AbortSignal.timeout(10000),
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json; charset=utf-8',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'svguest-report-relay/1.0'
        },
        body: JSON.stringify({
          message: `Add feedback screenshot (${image.source} #${index + 1})`,
          content: image.base64,
          branch
        })
      });
    } catch (err) {
      if (err && err.name === 'TimeoutError') {
        return { ok: false, timedOut: true, message: 'GitHub timed out while uploading screenshot.' };
      }
      return { ok: false, message: 'Could not reach GitHub to upload screenshot.' };
    }

    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        if (errJson && errJson.message) detail = String(errJson.message);
      } catch (_) {}
      return {
        ok: false,
        upstreamStatus: res.status,
        message: detail
          ? `Screenshot upload rejected (${res.status}: ${detail}).`
          : `Screenshot upload failed (HTTP ${res.status}).`
      };
    }

    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const url = isPrivate
      ? `https://github.com/${assetsRepo}/blob/${encodeURIComponent(branch)}/${encodedPath}?raw=true`
      : `https://raw.githubusercontent.com/${assetsRepo}/${encodeURIComponent(branch)}/${encodedPath}`;

    return {
      ok: true,
      url,
      path,
      source: image.source,
      width: image.width,
      height: image.height
    };
  }

  return async function handleReportRequest(request, env = {}) {
    const { originAllowed, cors } = reportCors(request, env);

    if (request.method === 'OPTIONS') {
      if (!originAllowed) {
        return jsonResponse(403, { ok: false, code: 'FORBIDDEN_ORIGIN', message: 'Origin is not allowed.' });
      }
      return new Response(null, { status: 204, headers: cors });
    }

    const token = String((env && env.GITHUB_REPORT_TOKEN) || '').trim();
    const repo = String((env && env.GITHUB_REPORT_REPO) || 'JieqiangHe/svguest').trim();
    const assetsRepo = String((env && env.GITHUB_ASSETS_REPO) || 'JieqiangHe/svguest-feedback-assets').trim();
    const assetsBranch = String((env && env.GITHUB_ASSETS_BRANCH) || 'main').trim();
    const assetsPrivate = /^(?:1|true|yes)$/i.test(String((env && env.GITHUB_ASSETS_PRIVATE) || '').trim());

    if (!REPO_RE.test(repo)) {
      return jsonResponse(500, { ok: false, code: 'INVALID_REPO', message: 'Invalid target repository configuration.' }, cors);
    }
    if (assetsRepo && !REPO_RE.test(assetsRepo)) {
      return jsonResponse(500, { ok: false, code: 'INVALID_ASSETS_REPO', message: 'Invalid screenshot repository configuration.' }, cors);
    }
    if (!BRANCH_RE.test(assetsBranch)) {
      return jsonResponse(500, { ok: false, code: 'INVALID_ASSETS_BRANCH', message: 'Invalid screenshot branch configuration.' }, cors);
    }

    if (request.method === 'GET') {
      return jsonResponse(200, {
        ok: true,
        service: 'svguest-report',
        configured: Boolean(token),
        repo,
        assetsRepo,
        maxImages: MAX_IMAGES,
        maxImageBytes: MAX_IMAGE_BYTES,
        maxBodyBytes: MAX_BODY_BYTES
      }, cors);
    }

    if (request.method !== 'POST') {
      return jsonResponse(405, { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'Use POST to submit feedback.' }, cors);
    }

    if (!originAllowed) {
      return jsonResponse(403, { ok: false, code: 'FORBIDDEN_ORIGIN', message: 'Origin is not allowed.' });
    }

    const contentLen = Number(request.headers.get('content-length') || 0);
    if (contentLen > MAX_BODY_BYTES) {
      return jsonResponse(413, { ok: false, code: 'PAYLOAD_TOO_LARGE', message: 'Feedback payload exceeds the 1.8 MB limit.' }, cors);
    }

    let rawText = '';
    try {
      rawText = await request.text();
    } catch (_) {
      return jsonResponse(400, { ok: false, code: 'READ_ERROR', message: 'Failed to read request body.' }, cors);
    }

    if (new TextEncoder().encode(rawText).byteLength > MAX_BODY_BYTES) {
      return jsonResponse(413, { ok: false, code: 'PAYLOAD_TOO_LARGE', message: 'Feedback payload exceeds the 1.8 MB limit.' }, cors);
    }

    let payload;
    try {
      payload = JSON.parse(rawText);
    } catch (_) {
      return jsonResponse(400, { ok: false, code: 'INVALID_JSON', message: 'Request body must be valid JSON.' }, cors);
    }

    const parsed = validateAndBuildPayload(payload);
    if (!parsed.ok) {
      return jsonResponse(parsed.status, { ok: false, code: parsed.code, message: parsed.message }, cors);
    }

    if (!token) {
      return jsonResponse(503, {
        ok: false,
        code: 'NOT_CONFIGURED',
        message: 'Direct feedback relay is not yet configured on this server. Use Open on GitHub or Copy instead.'
      }, cors);
    }

    const ip = getClientIp(request);
    const rl = checkRateLimit(ip);
    if (!rl.ok) {
      return jsonResponse(
        429,
        {
          ok: false,
          code: 'RATE_LIMITED',
          retryAfterSec: rl.retryAfterSec,
          message: `Too many reports from this network. Please wait ${rl.retryAfterSec}s or open an issue on GitHub.`
        },
        Object.assign({ 'Retry-After': String(rl.retryAfterSec) }, cors)
      );
    }

    // Upload screenshots sequentially to avoid GitHub branch-head 409 conflicts.
    const uploadedImages = [];
    if (parsed.images.length) {
      if (!assetsRepo) {
        return jsonResponse(503, {
          ok: false,
          code: 'ASSETS_NOT_CONFIGURED',
          message: 'Screenshot hosting is not configured on this server. Open on GitHub and paste your screenshot directly.'
        }, cors);
      }
      const nowMs = nowImpl();
      for (let i = 0; i < parsed.images.length; i++) {
        const up = await uploadImageToGitHub({
          fetchImpl,
          token,
          assetsRepo,
          branch: assetsBranch,
          isPrivate: assetsPrivate,
          image: parsed.images[i],
          index: i,
          nowMs: nowMs + i
        });
        if (!up.ok) {
          return jsonResponse(up.timedOut ? 504 : 502, {
            ok: false,
            code: up.timedOut ? 'UPSTREAM_TIMEOUT' : 'IMAGE_UPLOAD_FAILED',
            upstreamStatus: up.upstreamStatus,
            message: up.message
          }, cors);
        }
        uploadedImages.push(up);
      }
    }

    const issueBody = buildIssueBody(parsed, uploadedImages);
    const apiUrl = `https://api.github.com/repos/${repo}/issues`;
    let ghRes;
    try {
      ghRes = await fetchImpl(apiUrl, {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json; charset=utf-8',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'svguest-report-relay/1.0'
        },
        body: JSON.stringify({
          title: parsed.title,
          body: issueBody,
          labels: parsed.labels
        })
      });
    } catch (err) {
      if (err && err.name === 'TimeoutError') {
        return jsonResponse(504, {
          ok: false,
          code: 'UPSTREAM_TIMEOUT',
          message: 'GitHub API timed out from relay. Please try again or use Open on GitHub.'
        }, cors);
      }
      return jsonResponse(502, {
        ok: false,
        code: 'UPSTREAM_NETWORK',
        message: 'Could not reach GitHub API from relay. Please use Open on GitHub or Copy.'
      }, cors);
    }

    if (!ghRes.ok) {
      let detail = '';
      try {
        const errJson = await ghRes.json();
        if (errJson && errJson.message) detail = String(errJson.message);
      } catch (_) {}
      return jsonResponse(502, {
        ok: false,
        code: 'UPSTREAM_ERROR',
        upstreamStatus: ghRes.status,
        message: detail
          ? `GitHub API rejected the submission (${ghRes.status}: ${detail}).`
          : `GitHub API returned HTTP ${ghRes.status}.`
      }, cors);
    }

    let created = null;
    try {
      created = await ghRes.json();
    } catch (_) {}

    return jsonResponse(201, {
      ok: true,
      issueNumber: created && created.number ? created.number : null,
      issueUrl: created && created.html_url ? created.html_url : `https://github.com/${repo}/issues`,
      title: parsed.title,
      labels: parsed.labels,
      imageCount: uploadedImages.length
    }, cors);
  };
}

const defaultHandler = createReportHandler();

export async function onRequest(context) {
  try {
    return await defaultHandler(context.request, context.env || {});
  } catch (_) {
    let cors = {};
    try {
      cors = reportCors(context.request, context.env).cors;
    } catch (_) {
      // A malformed request may have caused the original error.
    }
    return jsonResponse(500, {
      ok: false,
      code: 'INTERNAL_ERROR',
      message: 'Unexpected server error.'
    }, cors);
  }
}
