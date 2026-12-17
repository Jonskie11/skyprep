import { session } from './storage.js';
import { createClient } from '@supabase/supabase-js';

let client = null;
let cacheKey = '';

export function getSupabaseClient(url, key) {
  if (!url || !key) return null;
  const nextKey = `${url}|${key}`;
  if (client && cacheKey === nextKey) return client;
  client = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: true,
      flowType: 'pkce',
      storage: window.session,
      storageKey: 'skychat.supabase',
    },
  });
  cacheKey = nextKey;
  return client;
}

export async function clearSupabaseSession() {
  if (!client) return;
  await client.auth.signOut({ scope: 'local' });
}
