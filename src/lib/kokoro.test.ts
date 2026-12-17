import { afterEach, describe, expect, it, vi } from 'vitest';

class FakeWorker {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  messages: unknown[] = [];

  postMessage(message: unknown): void {
    this.messages.push(message);
    const request = message as { type?: string; id?: number };
    if (request.type === 'preload' && request.id) {
      queueMicrotask(() => {
        this.onmessage?.({ data: { type: 'preloaded', id: request.id } } as MessageEvent);
      });
    }
  }

  terminate(): void {}
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('built-in voice preload', () => {
  it('loads the model once and resolves without generating audio', async () => {
    const worker = new FakeWorker();
    vi.stubGlobal('Worker', vi.fn(() => worker));
    vi.stubGlobal('window', {
      location: { href: 'http://localhost/' },
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
    });

    const { preloadBuiltinVoice } = await import('./kokoro');
    const first = preloadBuiltinVoice(undefined, ['af_heart']);
    const second = preloadBuiltinVoice(undefined, ['bf_emma']);

    expect(second).toBe(first);
    await expect(first).resolves.toBeUndefined();
    expect(worker.messages).toHaveLength(1);
    expect(worker.messages[0]).toMatchObject({
      type: 'preload',
      voices: ['af_heart'],
    });
  });
});
