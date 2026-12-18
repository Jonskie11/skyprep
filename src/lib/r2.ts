import { getSession } from './supabase';

const R2_URL = (
  import.meta.env.VITE_R2_URL || 'https://skyprep-turn.skyprep-turn.workers.dev'
).replace(/\/$/, '');
const URL_CACHE = new Map<string, { url: string; expires: number }>();

async function accessToken(): Promise<string> {
  const session = await getSession();
  return session?.access_token || '';
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error || `Storage request failed (${response.status}).`;
  } catch {
    return `Storage request failed (${response.status}).`;
  }
}

export async function uploadToR2(file: File, bucket: string, path: string): Promise<void> {
  const token = await accessToken();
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

export async function signR2Url(bucket: string, path: string): Promise<string | null> {
  const key = `${bucket}/${path}`;
  const cached = URL_CACHE.get(key);
  if (cached && cached.expires > Date.now() + 60_000) return cached.url;
  const token = await accessToken();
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
  const data = (await response.json()) as { url?: string };
  if (!data.url) return null;
  URL_CACHE.set(key, { url: data.url, expires: Date.now() + 55 * 60 * 1000 });
  return data.url;
}

export async function deleteR2Object(bucket: string, path: string): Promise<void> {
  const token = await accessToken();
  if (!token) return;
  const key = `${bucket}/${path}`;
  URL_CACHE.delete(key);
  await fetch(`${R2_URL}/storage/delete`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ bucket, path }),
  }).catch(() => {});
}

export function clearR2UrlCache(): void {
  URL_CACHE.clear();
}
