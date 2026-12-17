import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppState } from '../types';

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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('account-scoped saved state', () => {
  it('keeps each account separate and migrates legacy state once', async () => {
    vi.stubGlobal('localStorage', new MemoryStorage());
    vi.stubGlobal('indexedDB', undefined);
    const { loadState, saveState } = await import('./db');

    await saveState('user-a', { profile: { name: 'Account A' } } as AppState);
    expect((await loadState('user-a'))?.profile.name).toBe('Account A');
    expect(await loadState('user-b')).toBeNull();

    localStorage.setItem('skyprep.state.v1', JSON.stringify({ profile: { name: 'Legacy' } }));
    expect((await loadState('user-b'))?.profile.name).toBe('Legacy');
    expect(localStorage.getItem('skyprep.state.v1')).toBeNull();
    expect((await loadState('user-a'))?.profile.name).toBe('Account A');
    expect(await loadState('user-c')).toBeNull();
  });
});
