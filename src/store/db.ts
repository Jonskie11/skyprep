import type { AppState } from '../types';

const DB_NAME = 'skyprep';
const DB_VERSION = 1;
const STORE = 'app';
const LEGACY_KEY = 'state';
const LEGACY_LS_KEY = 'skyprep.state.v1';
const OWNER_KEY = 'skyprep.state.owner.v1';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open database'));
  });
  return dbPromise;
}

function idbKey(accountId: string): string {
  return `state:${accountId}`;
}

function lsKey(accountId: string): string {
  return `${LEGACY_LS_KEY}:${accountId}`;
}

function legacyOwner(): string {
  try {
    return localStorage.getItem(OWNER_KEY) || '';
  } catch {
    return '';
  }
}

function claimLegacy(accountId: string): void {
  try {
    localStorage.setItem(OWNER_KEY, accountId);
  } catch {
    // Storage can be unavailable; the scoped copy is still written.
  }
}

function readFromLocal(key: string): AppState | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as AppState) : null;
  } catch {
    return null;
  }
}

function writeToLocal(key: string, state: AppState): void {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // storage is full or unavailable — the app keeps working in memory
  }
}

async function readState(key: string, fallbackKey: string): Promise<AppState | null> {
  try {
    const db = await openDb();
    const value = await new Promise<AppState | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve((req.result as AppState) ?? null);
      req.onerror = () => reject(req.error);
    });
    if (value) return value;
  } catch {
    // IndexedDB is unavailable; use the local fallback below.
  }
  return readFromLocal(fallbackKey);
}

async function writeState(key: string, fallbackKey: string, state: AppState): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(state, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    writeToLocal(fallbackKey, state);
  }
}

async function deleteState(key: string, fallbackKey: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(fallbackKey);
  } catch {
    // ignore
  }
}

async function migrateLegacy(accountId: string): Promise<AppState | null> {
  const legacy = await readState(LEGACY_KEY, LEGACY_LS_KEY);
  if (!legacy) return null;
  const owner = legacyOwner();
  if (owner && owner !== accountId) return null;
  claimLegacy(accountId);
  await writeState(idbKey(accountId), lsKey(accountId), legacy);
  await deleteState(LEGACY_KEY, LEGACY_LS_KEY);
  return legacy;
}

export async function loadState(accountId?: string): Promise<AppState | null> {
  if (!accountId) return readState(LEGACY_KEY, LEGACY_LS_KEY);
  const scoped = await readState(idbKey(accountId), lsKey(accountId));
  if (scoped) return scoped;
  return migrateLegacy(accountId);
}

export async function saveState(accountId: string | undefined, state: AppState): Promise<void> {
  const key = accountId ? idbKey(accountId) : LEGACY_KEY;
  const fallback = accountId ? lsKey(accountId) : LEGACY_LS_KEY;
  await writeState(key, fallback, state);
}

export async function clearStoredState(accountId?: string): Promise<void> {
  const key = accountId ? idbKey(accountId) : LEGACY_KEY;
  const fallback = accountId ? lsKey(accountId) : LEGACY_LS_KEY;
  await deleteState(key, fallback);
  if (accountId && legacyOwner() === accountId) {
    await deleteState(LEGACY_KEY, LEGACY_LS_KEY);
  }
}
