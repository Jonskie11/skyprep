const DEFAULT_ORIGINS = ['https://sky-prep.github.io'];

function allowedOrigins(env) {
  return (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS.join(','))
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function corsHeaders(request, env) {
  const origins = allowedOrigins(env);
  const origin = request.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': origins.includes(origin) ? origin : origins[0] || '',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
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

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    if (url.pathname !== '/turn-credentials') {
      return new Response('Not found', { status: 404, headers: cors });
    }
    if (request.method !== 'GET') {
      return new Response('Method not allowed', { status: 405, headers: cors });
    }

    const user = await authenticatedUser(request, env);
    if (!user) {
      return new Response('Unauthorized', { status: 401, headers: cors });
    }
    if (!emailAllowed(user, env)) {
      return new Response('Forbidden', { status: 403, headers: cors });
    }

    const response = await cloudflareCredentials(user, env);
    if (!response.ok) {
      return new Response('TURN credential request failed', { status: 502, headers: cors });
    }

    return new Response(await response.text(), {
      status: 200,
      headers: {
        ...cors,
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  },
};
