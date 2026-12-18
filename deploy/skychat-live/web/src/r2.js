import { getAccessToken } from './supabase.js';

const TURN_API = import.meta.env.VITE_TURN_API || '';
const DEFAULT_URL = TURN_API.replace(/\/turn-credentials\/?$/, '');
const R2_URL = (import.meta.env.VITE_R2_URL || DEFAULT_URL).replace(/\/$/, '');
const URL_CACHE = new Map();

async function errorMessage(response) {
  try {
    const data = await response.json();
    return data?.error || `Storage request failed (${response.status}).`;
  } catch {
    return `Storage request failed (${response.status}).`;
  }
}

export function r2Configured() {
  return Boolean(R2_URL);
}

export async function uploadR2(file, bucket, path) {
  if (!R2_URL) throw new Error('File storage is not configured.');
  const token = await getAccessToken();
  if (!token) throw new Error('Sign in to upload files.');
  const response = await fetch(`${R2_URL}/storage/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Skyprep-Bucket': bucket,
      'X-Skyprep-Path': path,
      'X-Skyprep-Type': file.type || 'application/octet-stream',
    },
    body: file,
  });
  if (!response.ok) throw new Error(await errorMessage(response));
}

export async function signR2(bucket, path) {
  if (!R2_URL) return null;
  const key = `${bucket}/${path}`;
  const cached = URL_CACHE.get(key);
  if (cached && cached.expires > Date.now() + 60_000) return cached.url;
  const token = await getAccessToken();
  if (!token) return null;
  const response = await fetch(`${R2_URL}/storage/sign`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ bucket, path }),
  });
  if (!response.ok) return null;
  const data = await response.json();
  if (!data?.url) return null;
  URL_CACHE.set(key, { url: data.url, expires: Date.now() + 55 * 60 * 1000 });
  return data.url;
}

export async function deleteR2(bucket, path) {
  if (!R2_URL) return;
  const token = await getAccessToken();
  if (!token) return;
  URL_CACHE.delete(`${bucket}/${path}`);
  await fetch(`${R2_URL}/storage/delete`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ bucket, path }),
  }).catch(() => {});
}

export function clearR2UrlCache() {
  URL_CACHE.clear();
}
