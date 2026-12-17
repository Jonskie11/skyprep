import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SECRETS_FILE = process.env.SKYPREP_GDRIVE_SECRETS
  || path.join(HERE, '..', '..', '..', '.secrets', 'gdrive-oauth.json');
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const ROOT_FOLDER_NAME = 'SkyPrep';

function readConfig() {
  const fromEnv = {
    client_id: process.env.GOOGLE_DRIVE_CLIENT_ID || process.env.GOOGLE_OAUTH_CLIENT_ID || '',
    client_secret: process.env.GOOGLE_DRIVE_CLIENT_SECRET || process.env.GOOGLE_OAUTH_CLIENT_SECRET || '',
    refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN || '',
    folder_id: process.env.GOOGLE_DRIVE_FOLDER_ID || '',
    owner_email: process.env.GOOGLE_DRIVE_OWNER_EMAIL || '',
  };
  if (fromEnv.client_id && fromEnv.client_secret) return fromEnv;
  try {
    const saved = JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf8'));
    if (saved.client_id && saved.client_secret) {
      return {
        client_id: saved.client_id,
        client_secret: saved.client_secret,
        refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN || saved.refresh_token || '',
        folder_id: process.env.GOOGLE_DRIVE_FOLDER_ID || saved.folder_id || '',
        owner_email: process.env.GOOGLE_DRIVE_OWNER_EMAIL || saved.owner_email || '',
      };
    }
  } catch {
    // Drive is optional; the rest of the server keeps working without it.
  }
  return null;
}

const config = readConfig();
const tokenCache = new Map();

export function oauthClient() {
  return config ? { client_id: config.client_id, client_secret: config.client_secret } : null;
}

export function legacyConnection() {
  if (!config?.refresh_token) return null;
  return {
    key: 'legacy',
    refresh_token: config.refresh_token,
    root_folder_id: config.folder_id || '',
    account_email: config.owner_email || '',
  };
}

export function driveConfigured() {
  return Boolean(config);
}

function cacheKey(connection) {
  return connection.key || connection.refresh_token;
}

async function accessToken(connection) {
  if (!config) throw new Error('Google Drive is not configured.');
  if (!connection?.refresh_token) throw new Error('Google Drive is not connected.');
  const key = cacheKey(connection);
  const cached = tokenCache.get(key);
  if (cached && Date.now() < cached.until - 60_000) return cached.token;
  const body = new URLSearchParams({
    client_id: config.client_id,
    client_secret: config.client_secret,
    refresh_token: connection.refresh_token,
    grant_type: 'refresh_token',
  });
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Google Drive sign-in failed (${response.status}). Reconnect Drive.`);
  const token = data.access_token;
  tokenCache.set(key, { token, until: Date.now() + Number(data.expires_in || 3600) * 1000 });
  return token;
}

async function driveFetch(connection, url, init = {}, retry = true) {
  const token = await accessToken(connection);
  const headers = { ...(init.headers || {}), Authorization: `Bearer ${token}` };
  const response = await fetch(url, { ...init, headers });
  if (response.status === 401 && retry) {
    tokenCache.delete(cacheKey(connection));
    return driveFetch(connection, url, init, false);
  }
  return response;
}

async function driveJson(connection, url, init = {}) {
  const response = await driveFetch(connection, url, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || `Google Drive request failed (${response.status}).`;
    throw new Error(message);
  }
  return data;
}

function escapeQuery(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function findFolder(connection, name, parentId) {
  const q = encodeURIComponent(
    `name='${escapeQuery(name)}' and mimeType='${FOLDER_MIME}' and '${escapeQuery(parentId)}' in parents and trashed=false`
  );
  const found = await driveJson(
    connection,
    `${DRIVE_API}/files?q=${q}&fields=files(id,name,webViewLink)&pageSize=10&supportsAllDrives=true&includeItemsFromAllDrives=true`
  );
  return found.files?.[0] || null;
}

async function ensureRootFolder(connection) {
  if (connection.root_folder_id) {
    try {
      return await driveJson(
        connection,
        `${DRIVE_API}/files/${encodeURIComponent(connection.root_folder_id)}?fields=id,name,webViewLink&supportsAllDrives=true`
      );
    } catch {
      // The folder was deleted or belongs to another account; create a fresh one.
    }
  }
  let existing = null;
  try {
    existing = await findFolder(connection, ROOT_FOLDER_NAME, 'root');
  } catch {
    // drive.file may hide the listing; creating the folder still works.
  }
  if (existing) return existing;
  return driveJson(connection, `${DRIVE_API}/files?fields=id,name,webViewLink&supportsAllDrives=true`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: ROOT_FOLDER_NAME, mimeType: FOLDER_MIME, parents: ['root'] }),
  });
}

async function uploadToFolder(connection, filePath, name, mime, folderId) {
  const file = await fsp.readFile(filePath);
  const boundary = `skyprep_${randomUUID().replace(/-/g, '')}`;
  const metadata = JSON.stringify({ name, parents: [folderId] });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Type: ${mime || 'application/octet-stream'}\r\n\r\n`),
    file,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return driveJson(
    connection,
    `${UPLOAD_API}?uploadType=multipart&supportsAllDrives=true&fields=id,name,size,webViewLink`,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }
  );
}

export async function mirrorMaterial(material, connection, uploadsDir) {
  if (!connection?.refresh_token) throw new Error('Google Drive is not connected.');
  const filePath = path.join(uploadsDir, material.stored_name);
  if (!filePath.startsWith(uploadsDir) || !fs.existsSync(filePath)) throw new Error('The local file is missing.');
  const folder = await ensureRootFolder(connection);
  return uploadToFolder(connection, filePath, material.original_name, material.mime, folder.id);
}

export async function driveStatusFor(connection) {
  if (!connection?.refresh_token) return { connected: false };
  let account = connection.account_email || '';
  if (!account) {
    try {
      const about = await driveJson(connection, `${DRIVE_API}/about?fields=user(emailAddress,displayName)`);
      account = about?.user?.emailAddress || '';
    } catch {
      // drive.file can still upload even when the about endpoint is unavailable.
    }
  }
  const folder = await ensureRootFolder(connection);
  return {
    connected: true,
    account,
    folder: { id: folder.id, name: folder.name, url: folder.webViewLink || '' },
    rootFolderId: folder.id,
  };
}

export async function exchangeCode(code, redirectUri) {
  if (!config) throw new Error('Google Drive is not configured.');
  const body = new URLSearchParams({
    code,
    client_id: config.client_id,
    client_secret: config.client_secret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error_description || 'Google Drive authorization failed.');
  return data;
}

export async function googleAccount(accessTokenValue) {
  const response = await fetch(`${DRIVE_API}/about?fields=user(emailAddress,displayName)`, {
    headers: { Authorization: `Bearer ${accessTokenValue}` },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || 'Could not read the Google account.');
  return { email: data?.user?.emailAddress || '', name: data?.user?.displayName || '' };
}
