const DEFAULT_ORIGINS = [
  'https://sky-prep.github.io',
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'http://localhost:12000',
  'http://localhost:12001',
  'http://127.0.0.1:12000',
  'http://127.0.0.1:12001',
];

const BUCKETS = new Set(['study-materials', 'chat-files', 'story-media']);
const DEFAULT_MAX_UPLOAD = 100 * 1024 * 1024;
const SIGNED_URL_TTL = 60 * 60;
const encoder = new TextEncoder();

function allowedOrigins(env) {
  const configured = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return [...new Set([...configured, ...DEFAULT_ORIGINS])];
}

function corsHeaders(request, env) {
  const origins = allowedOrigins(env);
  const origin = request.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': origins.includes(origin) ? origin : origins[0] || '',
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Skyprep-Bucket, X-Skyprep-Path, X-Skyprep-Type',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Disposition',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(data, status, cors, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
  });
}

async function authenticatedUser(request, env) {
  const authorization = request.headers.get('Authorization') || '';
  if (!/^Bearer\s+\S+$/i.test(authorization)) return null;
  const response = await fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`, {
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: authorization,
    },
  });
  return response.ok ? response.json() : null;
}

function emailAllowed(user, env) {
  const allowed = (env.ALLOWED_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (!allowed.length) return true;
  return allowed.includes(String(user.email || '').toLowerCase());
}

async function cloudflareCredentials(user, env) {
  const ttl = Number(env.TURN_TTL || 86400);
  return fetch(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/generate-ice-servers`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ttl,
        customIdentifier: String(user.id || '').slice(0, 32),
      }),
    },
  );
}

function cleanPath(value) {
  const raw = String(value || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = raw.split('/').filter((part) => part && part !== '.' && part !== '..');
  const path = parts.join('/');
  return path.length <= 512 ? path : '';
}

function objectKey(bucket, path) {
  return `${bucket}/${path}`;
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || ''));
}

async function supabaseJson(env, token, path) {
  const response = await fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${path}`, {
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });
  if (!response.ok) return null;
  return response.json();
}

async function supabaseRpc(env, token, name, body) {
  const response = await fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body || {}),
  });
  if (!response.ok) return null;
  return response.json();
}

async function conversationMember(env, token, conversationId, userId) {
  if (!isUuid(conversationId)) return false;
  const query = new URLSearchParams({
    conversation_id: `eq.${conversationId}`,
    user_id: `eq.${userId}`,
    select: 'user_id',
    limit: '1',
  });
  const rows = await supabaseJson(env, token, `conversation_members?${query.toString()}`);
  return Array.isArray(rows) && rows.length > 0;
}

async function fileRow(env, token, bucket, path) {
  const query = new URLSearchParams({
    bucket: `eq.${bucket}`,
    path: `eq.${path}`,
    select: 'id,owner_id',
    limit: '1',
  });
  const rows = await supabaseJson(env, token, `files?${query.toString()}`);
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

async function storyVisible(env, token, bucket, path) {
  const row = await fileRow(env, token, bucket, path);
  if (!row) return false;
  const query = new URLSearchParams({
    file_id: `eq.${row.id}`,
    select: 'id',
    limit: '1',
  });
  const stories = await supabaseJson(env, token, `stories?${query.toString()}`);
  return Array.isArray(stories) && stories.length > 0;
}

async function canRead(env, token, user, bucket, path) {
  if (bucket === 'study-materials') return path.startsWith(`${user.id}/`);
  if (bucket === 'story-media') {
    if (path.startsWith(`${user.id}/`)) return true;
    const ownerId = path.split('/')[0];
    if (!isUuid(ownerId)) return false;
    const shared = await supabaseRpc(env, token, 'shares_conversation_with', { other_id: ownerId });
    if (!shared) return false;
    return storyVisible(env, token, bucket, path);
  }
  if (bucket === 'chat-files') {
    return conversationMember(env, token, path.split('/')[0], user.id);
  }
  return false;
}

async function canWrite(env, token, user, bucket, path) {
  if (bucket === 'study-materials' || bucket === 'story-media') {
    return path.startsWith(`${user.id}/`);
  }
  if (bucket === 'chat-files') {
    return conversationMember(env, token, path.split('/')[0], user.id);
  }
  return false;
}

async function canDelete(env, token, user, bucket, path) {
  if (bucket === 'study-materials' || bucket === 'story-media') {
    return path.startsWith(`${user.id}/`);
  }
  if (bucket === 'chat-files') {
    const row = await fileRow(env, token, bucket, path);
    return Boolean(row && row.owner_id === user.id);
  }
  return false;
}

function base64Url(bytes) {
  let binary = '';
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function signature(secret, value) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return base64Url(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
}

async function signedUrl(request, env, bucket, path) {
  if (!env.URL_SIGNING_SECRET) throw new Error('URL_SIGNING_SECRET is not configured.');
  const exp = Math.floor(Date.now() / 1000) + SIGNED_URL_TTL;
  const sig = await signature(env.URL_SIGNING_SECRET, `${bucket}/${path}:${exp}`);
  const url = new URL('/storage/file', request.url);
  url.searchParams.set('bucket', bucket);
  url.searchParams.set('path', path);
  url.searchParams.set('exp', String(exp));
  url.searchParams.set('sig', sig);
  return url.toString();
}

async function verifySignature(env, bucket, path, exp, sig) {
  if (!env.URL_SIGNING_SECRET || !sig) return false;
  const expires = Number(exp || 0);
  if (!Number.isFinite(expires) || expires < Math.floor(Date.now() / 1000)) return false;
  const expected = await signature(env.URL_SIGNING_SECRET, `${bucket}/${path}:${expires}`);
  return expected === sig;
}

function fileHeaders(object) {
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'private, max-age=3600');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/octet-stream');
  return headers;
}

async function handleUpload(request, env, cors, user) {
  const bucket = String(request.headers.get('X-Skyprep-Bucket') || '').trim();
  const path = cleanPath(request.headers.get('X-Skyprep-Path'));
  if (!BUCKETS.has(bucket) || !path) {
    return jsonResponse({ error: 'Invalid upload path.' }, 400, cors);
  }
  if (!(await canWrite(env, request.headers.get('Authorization').slice(7), user, bucket, path))) {
    return jsonResponse({ error: 'You cannot upload to that location.' }, 403, cors);
  }
  const length = Number(request.headers.get('Content-Length') || 0);
  const max = Number(env.MAX_UPLOAD_BYTES || DEFAULT_MAX_UPLOAD);
  if (length && length > max) {
    return jsonResponse({ error: `That file is larger than ${Math.round(max / 1024 / 1024)} MB.` }, 413, cors);
  }
  if (!request.body) return jsonResponse({ error: 'No file body was received.' }, 400, cors);
  const type = request.headers.get('X-Skyprep-Type') || 'application/octet-stream';
  await env.FILES.put(objectKey(bucket, path), request.body, {
    httpMetadata: { contentType: type },
    customMetadata: { owner: user.id },
  });
  return jsonResponse({ ok: true, bucket, path }, 200, cors);
}

async function handleSign(request, env, cors, user) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid request body.' }, 400, cors);
  }
  const bucket = String(body?.bucket || '').trim();
  const path = cleanPath(body?.path);
  if (!BUCKETS.has(bucket) || !path) {
    return jsonResponse({ error: 'Invalid file path.' }, 400, cors);
  }
  const token = request.headers.get('Authorization').slice(7);
  if (!(await canRead(env, token, user, bucket, path))) {
    return jsonResponse({ error: 'You cannot read that file.' }, 403, cors);
  }
  const key = objectKey(bucket, path);
  const head = await env.FILES.head(key);
  if (!head) return jsonResponse({ error: 'not_in_r2' }, 404, cors);
  return jsonResponse({ url: await signedUrl(request, env, bucket, path), size: head.size, mime: head.httpMetadata?.contentType || '' }, 200, cors);
}

async function handleDelete(request, env, cors, user) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid request body.' }, 400, cors);
  }
  const bucket = String(body?.bucket || '').trim();
  const path = cleanPath(body?.path);
  if (!BUCKETS.has(bucket) || !path) {
    return jsonResponse({ error: 'Invalid file path.' }, 400, cors);
  }
  const token = request.headers.get('Authorization').slice(7);
  if (!(await canDelete(env, token, user, bucket, path))) {
    return jsonResponse({ error: 'You cannot delete that file.' }, 403, cors);
  }
  await env.FILES.delete(objectKey(bucket, path));
  return jsonResponse({ ok: true }, 200, cors);
}

async function handleFile(request, env, cors) {
  const url = new URL(request.url);
  const bucket = String(url.searchParams.get('bucket') || '');
  const path = cleanPath(url.searchParams.get('path'));
  const exp = url.searchParams.get('exp') || '';
  const sig = url.searchParams.get('sig') || '';
  if (!BUCKETS.has(bucket) || !path || !(await verifySignature(env, bucket, path, exp, sig))) {
    return new Response('Link expired or invalid', { status: 403, headers: cors });
  }
  const key = objectKey(bucket, path);
  if (request.method === 'HEAD') {
    const object = await env.FILES.head(key);
    if (!object) return new Response('Not found', { status: 404, headers: cors });
    return new Response(null, { status: 200, headers: { ...cors, ...Object.fromEntries(fileHeaders(object)) } });
  }
  const range = request.headers.get('Range');
  const object = await env.FILES.get(key, range ? { range: request.headers } : undefined);
  if (!object) return new Response('Not found', { status: 404, headers: cors });
  const headers = new Headers({ ...cors, ...Object.fromEntries(fileHeaders(object)) });
  if (object.range) {
    const start = object.range.offset || 0;
    const length = object.range.length || object.size - start;
    headers.set('Content-Range', `bytes ${start}-${start + length - 1}/${object.size}`);
    headers.set('Content-Length', String(length));
    return new Response(object.body, { status: 206, headers });
  }
  return new Response(object.body, { status: 200, headers });
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    if (url.pathname === '/storage/file') return handleFile(request, env, cors);
    if (url.pathname === '/health') return jsonResponse({ ok: true }, 200, cors);

    if (!['/turn-credentials', '/storage/upload', '/storage/sign', '/storage/delete'].includes(url.pathname)) {
      return new Response('Not found', { status: 404, headers: cors });
    }

    const user = await authenticatedUser(request, env);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401, cors);
    if (!emailAllowed(user, env)) return jsonResponse({ error: 'Forbidden' }, 403, cors);

    if (url.pathname === '/turn-credentials') {
      if (request.method !== 'GET') return jsonResponse({ error: 'Method not allowed' }, 405, cors);
      const response = await cloudflareCredentials(user, env);
      if (!response.ok) return jsonResponse({ error: 'TURN credential request failed' }, 502, cors);
      return new Response(await response.text(), {
        status: 200,
        headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }
    if (url.pathname === '/storage/upload') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405, cors);
      return handleUpload(request, env, cors, user);
    }
    if (url.pathname === '/storage/sign') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405, cors);
      return handleSign(request, env, cors, user);
    }
    if (url.pathname === '/storage/delete') {
      if (request.method !== 'POST' && request.method !== 'DELETE') return jsonResponse({ error: 'Method not allowed' }, 405, cors);
      return handleDelete(request, env, cors, user);
    }
    return new Response('Not found', { status: 404, headers: cors });
  },
};
