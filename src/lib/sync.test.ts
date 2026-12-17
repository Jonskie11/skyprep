import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Attempt } from '../types';

class MemoryStorage {
  private data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function signIn(id: string): void {
  localStorage.setItem(
    'skyprep.skychat.session',
    JSON.stringify({ token: `token-${id}`, user: { id, name: id, email: `${id}@example.com` } })
  );
}

function attempt(id: string): Attempt {
  return {
    id,
    subjectIds: [],
    mode: 'review',
    score: 1,
    total: 1,
    startedAt: '2026-01-01T00:00:00.000Z',
    finishedAt: '2026-01-01T00:01:00.000Z',
    durationSec: 60,
    items: [],
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('account-scoped sync queue', () => {
  it('keeps pending attempts separate when another account signs in', async () => {
    vi.stubGlobal('localStorage', new MemoryStorage());
    const { pendingAttempts, queueUnsyncedAttempts } = await import('./sync');

    signIn('user-a');
    queueUnsyncedAttempts([attempt('a-1')], []);
    expect(pendingAttempts().map((item) => item.id)).toEqual(['a-1']);

    signIn('user-b');
    expect(pendingAttempts()).toEqual([]);
    queueUnsyncedAttempts([attempt('b-1')], []);
    expect(pendingAttempts().map((item) => item.id)).toEqual(['b-1']);

    signIn('user-a');
    expect(pendingAttempts().map((item) => item.id)).toEqual(['a-1']);
  });

  it('moves a legacy queue to the first account that opens it', async () => {
    vi.stubGlobal('localStorage', new MemoryStorage());
    localStorage.setItem(
      'skyprep.sync.attempts.v1',
      JSON.stringify([{ id: 'legacy-1', subject: 'Math', mode: 'review', score: 1, total: 1, takenAt: '2026-01-01T00:00:00.000Z', durationSec: 60 }])
    );
    signIn('user-a');
    const { pendingAttempts } = await import('./sync');

    expect(pendingAttempts().map((item) => item.id)).toEqual(['legacy-1']);
    expect(localStorage.getItem('skyprep.sync.attempts.v1')).toBeNull();

    signIn('user-b');
    expect(pendingAttempts()).toEqual([]);
  });
});
