import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_TTS_SETTINGS,
  loadTtsSettings,
  synthesizeSpeech,
  ttsConfigured,
  ttsEngineLabel,
  warmTts,
} from './tts';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('tts settings', () => {
  it('treats device voices as ready without configuration', () => {
    expect(ttsConfigured({ ...DEFAULT_TTS_SETTINGS, engine: 'device' })).toBe(true);
  });

  it('treats the Edge and built-in voices as ready without configuration', () => {
    expect(DEFAULT_TTS_SETTINGS.engine).toBe('edge');
    expect(ttsConfigured(DEFAULT_TTS_SETTINGS)).toBe(true);
    expect(ttsConfigured({ ...DEFAULT_TTS_SETTINGS, engine: 'builtin' })).toBe(true);
  });

  it('requires a clone URL and voice when the clone engine is selected', () => {
    expect(ttsConfigured({ ...DEFAULT_TTS_SETTINGS, engine: 'clone', cloneUrl: '' })).toBe(false);
    expect(ttsConfigured({ ...DEFAULT_TTS_SETTINGS, engine: 'clone', cloneVoice: '' })).toBe(false);
    expect(ttsConfigured({ ...DEFAULT_TTS_SETTINGS, engine: 'clone' })).toBe(true);
  });

  it('migrates the old ElevenLabs setting to the built-in voice', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, String(value)),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    });
    store.set(
      'skyprep.tts.v1',
      JSON.stringify({ engine: 'elevenlabs', elevenApiKey: 'sk_test', cloneUrl: '', cloneVoice: 'woman' })
    );

    const settings = loadTtsSettings();
    expect(settings.engine).toBe('builtin');
    expect(settings.builtinVoice).toBe('af_heart');
    expect('elevenApiKey' in settings).toBe(false);
  });

  it('moves an old default clone selection back to the built-in voice', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, String(value)),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    });
    store.set(
      'skyprep.tts.v1',
      JSON.stringify({ engine: 'clone', cloneUrl: 'http://localhost:12003', cloneVoice: 'woman' })
    );

    expect(loadTtsSettings().engine).toBe('builtin');
  });

  it('keeps a clone engine the reader explicitly chose', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, String(value)),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    });
    store.set(
      'skyprep.tts.v1',
      JSON.stringify({
        engine: 'clone',
        engineExplicit: true,
        cloneUrl: 'http://localhost:12003',
        cloneVoice: 'woman',
      })
    );

    expect(loadTtsSettings().engine).toBe('clone');
  });

  it('labels each engine', () => {
    expect(ttsEngineLabel('device')).toMatch(/Device/);
    expect(ttsEngineLabel('edge')).toMatch(/Edge/);
    expect(ttsEngineLabel('builtin')).toMatch(/Built-in/);
    expect(ttsEngineLabel('clone')).toMatch(/clone/i);
  });

  it('explains when the studio clone cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(
      synthesizeSpeech('Hello', {
        ...DEFAULT_TTS_SETTINGS,
        engine: 'clone',
        cloneUrl: 'http://127.0.0.1:9',
        cloneVoice: 'woman',
      })
    ).rejects.toThrow(/tts-server proxy/);
  });

  it('aborts a pending studio request immediately', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        });
      })
    );
    const controller = new AbortController();
    const pending = synthesizeSpeech(
      'Stop this',
      { ...DEFAULT_TTS_SETTINGS, engine: 'clone', cloneUrl: 'http://127.0.0.1:12003', cloneVoice: 'woman' },
      undefined,
      controller.signal
    );
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('warms the Edge voice service before playback', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await warmTts(DEFAULT_TTS_SETTINGS);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/health$/);
  });

  it('resolves a relative audio link from the proxy', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ audio_url: '/audio/ticket-1' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/wav' }), {
          status: 200,
          headers: { 'content-type': 'audio/wav' },
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const blob = await synthesizeSpeech('Relative link check', {
      ...DEFAULT_TTS_SETTINGS,
      engine: 'clone',
      cloneUrl: 'http://127.0.0.1:12003',
      cloneVoice: 'woman',
    });

    expect(blob.size).toBe(3);
    expect(fetchMock.mock.calls[1][0]).toBe('http://127.0.0.1:12003/audio/ticket-1');
  });
});
