import { createClient } from '@supabase/supabase-js';
import { loadSession } from './skychat';
import { SUPABASE_KEY, SUPABASE_URL } from './supabase';

export const GOOGLE_DRIVE_SCOPE = 'openid email https://www.googleapis.com/auth/drive.file';

const CONNECTION_PREFIX = 'skyprep.drive.connection.';
const MATERIALS_PREFIX = 'skyprep.drive.materials.';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

export interface DriveFolder {
  id: string;
  name: string;
  url?: string;
}

export interface DriveConnection {
  accessToken: string;
  expiresAt: number;
  account?: string;
  folder?: DriveFolder;
}

export interface DriveFile {
  id: string;
  name: string;
  webViewLink?: string;
}

function ownerKey(prefix: string): string {
  const owner = loadSession()?.user?.id;
  return owner ? `${prefix}${owner}` : '';
}

export function loadDriveConnection(): DriveConnection | null {
  const key = ownerKey(CONNECTION_PREFIX);
  if (!key) return null;
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null') as DriveConnection | null;
    if (!parsed?.accessToken || !parsed.expiresAt) return null;
    if (parsed.expiresAt <= Date.now() + 60_000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveDriveConnection(connection: DriveConnection): void {
  const key = ownerKey(CONNECTION_PREFIX);
  if (!key) return;
  localStorage.setItem(key, JSON.stringify(connection));
}

export function clearDriveConnection(): void {
  const key = ownerKey(CONNECTION_PREFIX);
  if (key) localStorage.removeItem(key);
}

export function saveDriveConnectionFromUrl(raw: string): DriveConnection | null {
  try {
    const url = new URL(raw);
    const payload = url.searchParams.get('connection');
    if (!payload) return null;
    const connection = JSON.parse(payload) as DriveConnection;
    if (!connection.accessToken || !connection.expiresAt) return null;
    saveDriveConnection(connection);
    return connection;
  } catch {
    return null;
  }
}

function materialKey(): string {
  return ownerKey(MATERIALS_PREFIX);
}

export function driveMaterialLinks(): Record<string, { url: string; syncedAt: string }> {
  const key = materialKey();
  if (!key) return {};
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveDriveMaterialLink(id: string, url: string): void {
  const key = materialKey();
  if (!key) return;
  const links = driveMaterialLinks();
  links[id] = { url, syncedAt: new Date().toISOString() };
  localStorage.setItem(key, JSON.stringify(links));
}

let oauthClient: ReturnType<typeof createClient> | null = null;

export function driveOAuthClient(): ReturnType<typeof createClient> | null {
  if (!SUPABASE_URL || !SUPABASE_KEY) return null;
  if (!oauthClient) {
    oauthClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: false,
        detectSessionInUrl: true,
        flowType: 'pkce',
        storage: window.sessionStorage,
        storageKey: 'skyprep.drive.oauth',
      },
    });
  }
  return oauthClient;
}

export async function startDriveOAuth(): Promise<void> {
  const client = driveOAuthClient();
  if (!client) throw new Error('Google Drive needs the Supabase build.');
  const redirectTo = `${window.location.origin}${window.location.pathname}#/drive-connect?oauth=1`;
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      scopes: GOOGLE_DRIVE_SCOPE,
      queryParams: { prompt: 'consent', access_type: 'offline' },
    },
  });
  if (error) throw error;
}

export async function finishDriveOAuth(): Promise<{ accessToken: string; expiresAt: number; account?: string } | null> {
  const client = driveOAuthClient();
  if (!client) return null;
  const returning = window.location.search.includes('code=') || window.location.hash.includes('code=');
  const attempts = returning ? 12 : 1;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const { data, error } = await client.auth.getSession();
    if (!error && data.session?.provider_token) {
      return {
        accessToken: data.session.provider_token,
        expiresAt: (data.session.expires_at || Math.floor(Date.now() / 1000) + 3600) * 1000,
        account: data.session.user.email || undefined,
      };
    }
    if (attempt + 1 < attempts) await new Promise((resolve) => window.setTimeout(resolve, 350));
  }
  return null;
}

export async function clearDriveOAuthSession(): Promise<void> {
  const client = driveOAuthClient();
  if (client) await client.auth.signOut({ scope: 'local' }).catch(() => {});
}

async function driveFetch(connection: DriveConnection, url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    headers: { ...(init.headers || {}), Authorization: `Bearer ${connection.accessToken}` },
  });
  if (response.status === 401) {
    clearDriveConnection();
    throw new Error('Google Drive access expired. Connect Drive again.');
  }
  return response;
}

async function driveJson<T>(connection: DriveConnection, url: string, init: RequestInit = {}): Promise<T> {
  const response = await driveFetch(connection, url, init);
  const data = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
  if (!response.ok) {
    throw new Error(data?.error?.message || `Google Drive request failed (${response.status}).`);
  }
  return data as T;
}

export async function ensureDriveFolder(connection: DriveConnection): Promise<DriveFolder> {
  if (connection.folder?.id) return connection.folder;
  const query = encodeURIComponent(`name='SkyPrep' and mimeType='${FOLDER_MIME}' and trashed=false`);
  const found = await driveJson<{ files?: Array<{ id: string; name: string; webViewLink?: string }> }>(
    connection,
    `${DRIVE_API}/files?q=${query}&fields=files(id,name,webViewLink)&pageSize=10&spaces=drive`
  );
  const existing = found.files?.[0];
  if (existing) {
    const folder = { id: existing.id, name: existing.name, url: existing.webViewLink };
    connection.folder = folder;
    saveDriveConnection(connection);
    return folder;
  }
  const created = await driveJson<{ id: string; name: string; webViewLink?: string }>(
    connection,
    `${DRIVE_API}/files?fields=id,name,webViewLink`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'SkyPrep', mimeType: FOLDER_MIME, parents: ['root'] }),
    }
  );
  const folder = { id: created.id, name: created.name, url: created.webViewLink };
  connection.folder = folder;
  saveDriveConnection(connection);
  return folder;
}

export async function uploadFileToDrive(
  connection: DriveConnection,
  folderId: string,
  name: string,
  mime: string,
  blob: Blob
): Promise<DriveFile> {
  const boundary = `skyprep_${crypto.randomUUID().replace(/-/g, '')}`;
  const metadata = new Blob([JSON.stringify({ name, parents: [folderId] })], { type: 'application/json' });
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
    metadata,
    `\r\n--${boundary}\r\nContent-Type: ${mime || 'application/octet-stream'}\r\n\r\n`,
    blob,
    `\r\n--${boundary}--\r\n`,
  ]);
  return driveJson<DriveFile>(
    connection,
    `${UPLOAD_API}?uploadType=multipart&fields=id,name,webViewLink`,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }
  );
}
