import { supabaseApi } from './supabaseBackend.js';
import {
  SUPABASE_KEY,
  SUPABASE_URL,
  getAccessToken,
  getRefreshToken,
  getToken,
  setRefreshToken,
  setToken,
  supabaseConfigured,
} from './supabase.js';

export { SUPABASE_KEY, SUPABASE_URL, getRefreshToken, getToken, setRefreshToken, setToken, supabaseConfigured };

export const API_BASE = '';
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
export const SKYPREP_URL = import.meta.env.VITE_SKYPREP_URL || '../';

export async function api(path, options = {}) {
  return supabaseApi(path, options);
}

export async function getServerConfig() {
  return {
    supabaseUrl: SUPABASE_URL,
    supabaseKey: SUPABASE_KEY,
    googleClientId: GOOGLE_CLIENT_ID,
    skyprepUrl: SKYPREP_URL,
  };
}

export function fileUrl(file) {
  if (!file) return '';
  return file.url || '';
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

export { getAccessToken };
