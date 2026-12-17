import http from 'node:http';
import crypto from 'node:crypto';

const PORT = Number(process.env.PORT || 12003);
const UPSTREAM = (process.env.TTS_UPSTREAM || 'http://localhost:8000').replace(/\/+$/, '');
const API_KEY = process.env.TTS_API_KEY || '12345';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '600',
};

const AUDIO_TTL_MS = 10 * 60 * 1000;
const audioTickets = new Map();
const cleanup = setInterval(() => {
  const now = Date.now();
  for (const [id, ticket] of audioTickets) if (ticket.expires < now) audioTickets.delete(id);
}, 60_000);
cleanup.unref();

function rememberAudio(url) {
  const id = crypto.randomUUID();
  audioTickets.set(id, { url, expires: Date.now() + AUDIO_TTL_MS });
  return `/audio/${id}`;
}

function json(res, status, body) {
  res.writeHead(status, { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function proxy(req, res, path) {
  const headers = { Authorization: `Bearer ${API_KEY}` };
  if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];
  const body = req.method === 'POST' ? await readBody(req) : undefined;

  const upstream = await fetch(`${UPSTREAM}${path}`, {
    method: req.method,
    headers,
    body,
  });

  const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
  const buffer = Buffer.from(await upstream.arrayBuffer());
  res.writeHead(upstream.status, {
    ...CORS,
    'Content-Type': contentType,
    'Content-Length': buffer.length,
    'Cache-Control': 'no-store',
  });
  res.end(buffer);
}

async function generate(req, res) {
  const headers = { Authorization: `Bearer ${API_KEY}` };
  if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];

  const upstream = await fetch(`${UPSTREAM}/generate`, {
    method: 'POST',
    headers,
    body: await readBody(req),
  });

  const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
  if (contentType.includes('application/json')) {
    const data = await upstream.json();
    if (data && typeof data.audio_url === 'string') data.audio_url = rememberAudio(data.audio_url);
    json(res, upstream.status, data);
    return;
  }

  const buffer = Buffer.from(await upstream.arrayBuffer());
  res.writeHead(upstream.status, {
    ...CORS,
    'Content-Type': contentType,
    'Content-Length': buffer.length,
    'Cache-Control': 'no-store',
  });
  res.end(buffer);
}

async function audio(res, id) {
  const ticket = audioTickets.get(id);
  if (!ticket || ticket.expires < Date.now()) {
    audioTickets.delete(id);
    json(res, 404, { error: 'This audio link expired. Generate the audio again.' });
    return;
  }
  audioTickets.delete(id);

  const upstream = await fetch(ticket.url);
  if (!upstream.ok) {
    json(res, upstream.status, { error: 'The generated audio could not be downloaded.' });
    return;
  }
  const buffer = Buffer.from(await upstream.arrayBuffer());
  res.writeHead(200, {
    ...CORS,
    'Content-Type': upstream.headers.get('content-type') || 'audio/wav',
    'Content-Length': buffer.length,
    'Cache-Control': 'private, max-age=3600',
  });
  res.end(buffer);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    res.end();
    return;
  }

  try {
    if (req.method === 'GET' && req.url === '/health') {
      const response = await fetch(`${UPSTREAM}/health`, { headers: { Authorization: `Bearer ${API_KEY}` } });
      const body = await response.text();
      res.writeHead(response.status, { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(body);
      return;
    }

    if (req.method === 'GET' && req.url === '/voices') {
      await proxy(req, res, '/voices');
      return;
    }

    if (req.method === 'POST' && req.url === '/generate') {
      await generate(req, res);
      return;
    }

    if (req.method === 'GET' && req.url.startsWith('/audio/')) {
      await audio(res, req.url.slice('/audio/'.length));
      return;
    }

    json(res, 404, { error: 'Not found. Use GET /voices, POST /generate, GET /audio/:id, or GET /health.' });
  } catch (err) {
    json(res, 502, { error: err instanceof Error ? err.message : 'The upstream voice server could not be reached.' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[tts-proxy] listening on http://0.0.0.0:${PORT}`);
  console.log(`[tts-proxy] forwarding to ${UPSTREAM}`);
});
