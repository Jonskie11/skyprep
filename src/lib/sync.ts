import type { Attempt, Subject } from '../types';
import { loadSession } from './skychat';
import { getSupabase, setSessionTokens, tokenClient, tokenUserId } from './supabase';

const QUEUE_KEY = 'skyprep.sync.attempts';
const DONE_KEY = 'skyprep.sync.done';
const LEGACY_QUEUE_KEY = 'skyprep.sync.attempts.v1';
const LEGACY_DONE_KEY = 'skyprep.sync.done.v1';
const OWNER_KEY = 'skyprep.sync.owner.v1';
const MAX_DONE = 4000;

export interface PendingAttempt {
  id: string;
  subject: string;
  mode: Attempt['mode'];
  score: number;
  total: number;
  takenAt: string;
  durationSec: number;
  label?: string;
}

export type SyncStatus = 'idle' | 'pending' | 'syncing' | 'synced' | 'offline' | 'error' | 'signed-out';

export interface SyncResult {
  status: SyncStatus;
  synced: number;
  pending: number;
}

function readArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    const value = raw ? JSON.parse(raw) : [];
    return Array.isArray(value) ? (value as T[]) : [];
  } catch {
    return [];
  }
}

function writeArray(key: string, value: unknown[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable in private browsing; the app still works in memory.
  }
}

function currentAccountId(): string {
  return loadSession()?.user?.id || '';
}

function scopedKeys(): { queue: string; done: string } | null {
  const accountId = currentAccountId();
  if (!accountId) return null;
  const queue = `${QUEUE_KEY}.${accountId}`;
  const done = `${DONE_KEY}.${accountId}`;
  migrateLegacy(accountId, queue, done);
  return { queue, done };
}

function migrateLegacy(accountId: string, queueKey: string, doneKey: string): void {
  let owner = '';
  try {
    owner = localStorage.getItem(OWNER_KEY) || '';
  } catch {
    return;
  }
  if (owner && owner !== accountId) return;
  const legacyQueue = readArray<PendingAttempt>(LEGACY_QUEUE_KEY);
  const legacyDone = readArray<string>(LEGACY_DONE_KEY);
  if (!legacyQueue.length && !legacyDone.length) return;
  try {
    localStorage.setItem(OWNER_KEY, accountId);
    if (!localStorage.getItem(queueKey)) writeArray(queueKey, legacyQueue);
    if (!localStorage.getItem(doneKey)) writeArray(doneKey, legacyDone);
    localStorage.removeItem(LEGACY_QUEUE_KEY);
    localStorage.removeItem(LEGACY_DONE_KEY);
  } catch {
    // The legacy queue stays in place and will be retried next time.
  }
}

export function pendingAttempts(): PendingAttempt[] {
  const keys = scopedKeys();
  return keys ? readArray<PendingAttempt>(keys.queue) : [];
}

function subjectLabel(attempt: Attempt, subjects: Subject[]): string {
  const names = attempt.subjectIds
    .map((id) => subjects.find((subject) => subject.id === id)?.name)
    .filter(Boolean);
  if (names.length) return names.join(' · ');
  return attempt.label || (attempt.mode === 'exam' ? 'Timed exam' : 'Practice');
}

export function queueUnsyncedAttempts(attempts: Attempt[], subjects: Subject[]): number {
  const keys = scopedKeys();
  if (!keys) return 0;
  const done = new Set(readArray<string>(keys.done));
  const queue = readArray<PendingAttempt>(keys.queue);
  const queued = new Set(queue.map((item) => item.id));
  let changed = false;
  for (const attempt of attempts) {
    if (done.has(attempt.id) || queued.has(attempt.id)) continue;
    queue.push({
      id: attempt.id,
      subject: subjectLabel(attempt, subjects),
      mode: attempt.mode,
      score: attempt.score,
      total: attempt.total,
      takenAt: attempt.finishedAt || attempt.startedAt,
      durationSec: attempt.durationSec,
      label: attempt.label,
    });
    queued.add(attempt.id);
    changed = true;
  }
  if (changed) writeArray(keys.queue, queue);
  return queue.length;
}

async function syncClient() {
  const session = loadSession();
  if (!session?.token || session.offline) return null;
  const supabase = getSupabase();
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session && data.session.user.id === session.user.id) {
      return { client: supabase, ownerId: data.session.user.id };
    }
    if (session.refreshToken) {
      const refreshed = await setSessionTokens(session.token, session.refreshToken);
      if (refreshed) return { client: supabase, ownerId: refreshed.user.id };
    }
  }
  const client = tokenClient(session.token);
  const ownerId = tokenUserId(session.token) || session.user.id;
  return client ? { client, ownerId } : null;
}

export async function flushPendingAttempts(): Promise<SyncResult> {
  const session = loadSession();
  if (!session?.token || session.offline) {
    return { status: 'signed-out', synced: 0, pending: pendingAttempts().length };
  }
  const keys = scopedKeys();
  if (!keys) return { status: 'signed-out', synced: 0, pending: 0 };
  const queue = readArray<PendingAttempt>(keys.queue);
  if (!queue.length) return { status: 'synced', synced: 0, pending: 0 };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { status: 'offline', synced: 0, pending: queue.length };
  }
  let synced = 0;
  try {
    const target = await syncClient();
    if (!target) return { status: 'signed-out', synced: 0, pending: queue.length };
    for (let offset = 0; offset < queue.length; offset += 200) {
      const batch = queue.slice(offset, offset + 200);
      const rows = batch.map((item) => ({
        id: item.id,
        owner_id: target.ownerId,
        subject: item.subject,
        mode: item.mode,
        score: item.score,
        total: item.total,
        taken_at: item.takenAt,
        synced_at: new Date().toISOString(),
        payload: item,
      }));
      const { error } = await target.client.from('study_attempts').upsert(rows, { onConflict: 'id' });
      if (error) throw new Error(error.message);
      const sent = new Set(batch.map((item) => item.id));
      const done = readArray<string>(keys.done);
      const doneSet = new Set(done);
      for (const id of sent) doneSet.add(id);
      writeArray(keys.done, [...doneSet].slice(-MAX_DONE));
      writeArray(keys.queue, readArray<PendingAttempt>(keys.queue).filter((item) => !sent.has(item.id)));
      synced += batch.length;
    }
    window.dispatchEvent(new CustomEvent('skyprep:sync', { detail: { pending: pendingAttempts().length, status: 'synced' } }));
    return { status: 'synced', synced, pending: pendingAttempts().length };
  } catch {
    return { status: 'error', synced, pending: pendingAttempts().length };
  }
}
