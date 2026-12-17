import { storage } from './storage.js';
const configured = import.meta.env.VITE_API_URL || window.SKYCHAT_API || '';
const devPort = ['12000', '12002'].includes(window.location.port);
export const API_BASE = (configured || (devPort ? `${window.location.protocol}//${window.location.hostname}:12001` : window.location.origin)).replace(/\/$/, '');
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
export async function getServerConfig() {
  try {
    return await api('/api/config', { token: '' });
  } catch {
    return {};
  }
}
export const SKYPREP_URL = import.meta.env.VITE_SKYPREP_URL || '../';
export const TOKEN_KEY = 'skychat.token';

export function getToken() {
  return storage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) storage.setItem(TOKEN_KEY, token);
  else storage.removeItem(TOKEN_KEY);
}

export async function api(path, options = {}) {
  const token = options.token ?? getToken();
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let body = options.body;
  if (options.form) {
    body = options.form;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method || (body ? 'POST' : 'GET'),
    headers,
    body,
  });
  const type = response.headers.get('content-type') || '';
  const payload = type.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) {
    const error = new Error(payload?.error || payload || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

export function fileUrl(file) {
  if (!file) return '';
  const token = encodeURIComponent(getToken());
  return `${API_BASE}${file.url}?token=${token}`;
}

export function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}
