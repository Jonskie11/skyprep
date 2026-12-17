import { storage } from './storage.js';
import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
export const TOKEN_KEY = 'skychat.token';
export const REFRESH_KEY = 'skychat.refresh';

let client = null;
let cacheKey = '';

export function supabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

export function getSupabaseClient(url = SUPABASE_URL, key = SUPABASE_KEY) {
  if (!url || !key) return null;
  const nextKey = `${url}|${key}`;
  if (client && cacheKey === nextKey) return client;
  client = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
      storage,
      // SkyPrep stores the shared Supabase session under this key. Using the
      // same key lets SkyChat open already signed in, including in a new tab.
      storageKey: 'skyprep.supabase',
    },
  });
  cacheKey = nextKey;
  return client;
}

export function getSupabase() {
  return getSupabaseClient();
}

export function decodeJwt(token) {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(escape(atob(base64))));
  } catch {
    return null;
  }
}

export function currentUserId() {
  const token = storage.getItem(TOKEN_KEY) || '';
  return decodeJwt(token)?.sub || '';
}

export async function getSession() {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session || null;
}

export async function getAccessToken() {
  const session = await getSession();
  return session?.access_token || storage.getItem(TOKEN_KEY) || '';
}

export function getToken() {
  return storage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) storage.setItem(TOKEN_KEY, token);
  else storage.removeItem(TOKEN_KEY);
}

export function getRefreshToken() {
  return storage.getItem(REFRESH_KEY) || '';
}

export function setRefreshToken(token) {
  if (token) storage.setItem(REFRESH_KEY, token);
  else storage.removeItem(REFRESH_KEY);
}

export async function getRequestClient() {
  const stored = storage.getItem(TOKEN_KEY) || '';
  const claims = decodeJwt(stored);
  const fresh = !claims?.exp || Number(claims.exp) * 1000 > Date.now() + 30_000;
  if (stored && fresh) {
    const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${stored}` } },
    });
    try {
      supabase.realtime.setAuth(stored);
    } catch {
      // Realtime is optional for one-shot REST calls.
    }
    return supabase;
  }
  const session = await getSession();
  if (session) {
    const supabase = getSupabase();
    if (supabase) return supabase;
  }
  const refresh = storage.getItem(REFRESH_KEY) || '';
  const supabase = getSupabase();
  if (refresh && supabase) {
    const { data, error } = await supabase.auth.refreshSession({ refresh_token: refresh });
    if (!error && data.session) {
      setToken(data.session.access_token);
      setRefreshToken(data.session.refresh_token || refresh);
      return supabase;
    }
  }
  return null;
}

export async function currentUser() {
  const token = storage.getItem(TOKEN_KEY) || '';
  const payload = decodeJwt(token);
  if (payload?.sub && (!payload.exp || Number(payload.exp) * 1000 > Date.now())) {
    return { id: payload.sub, email: payload.email };
  }
  const session = await getSession();
  if (session?.user) return session.user;
  return payload?.sub ? { id: payload.sub, email: payload.email } : null;
}

export async function signOut() {
  const supabase = getSupabase();
  if (supabase) await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  setToken('');
  setRefreshToken('');
}

export async function clearSupabaseSession() {
  await signOut();
}
