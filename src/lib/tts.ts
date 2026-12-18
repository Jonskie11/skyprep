import { BUILTIN_VOICES, preloadBuiltinVoice } from './kokoro';
import { SUPABASE_URL } from './supabase';

export { BUILTIN_VOICES };
export type TtsEngine = 'edge' | 'builtin' | 'device' | 'clone';

export interface TtsSettings {
  engine: TtsEngine;
  builtinVoice: string;
  edgeUrl: string;
  edgeVoice: string;
  cloneUrl: string;
  cloneApiKey: string;
  cloneVoice: string;
  /** True once the reader has deliberately picked an engine in this version. */
  engineExplicit: boolean;
}

export interface TtsVoice {
  id: string;
  name: string;
}

const STORAGE_KEY = 'skyprep.tts.v1';

export const DEFAULT_CLONE_URL = 'http://localhost:12003';
export const DEFAULT_BUILTIN_VOICE = 'af_heart';
export const DEFAULT_EDGE_VOICE = 'en-US-AriaNeural';
export const PUBLIC_EDGE_URL = 'https://hgpvpplcwrpvejkvgbdb.supabase.co/functions/v1/edge-tts';

export const EDGE_VOICES: TtsVoice[] = [
  { id: 'en-US-AriaNeural', name: 'Aria · warm American female' },
  { id: 'en-US-AvaNeural', name: 'Ava · natural American female' },
  { id: 'en-US-EmmaNeural', name: 'Emma · clear American female' },
  { id: 'en-US-JennyNeural', name: 'Jenny · friendly American female' },
  { id: 'en-US-ChristopherNeural', name: 'Christopher · calm American male' },
  { id: 'en-US-GuyNeural', name: 'Guy · warm American male' },
  { id: 'en-GB-SoniaNeural', name: 'Sonia · British female' },
  { id: 'en-GB-RyanNeural', name: 'Ryan · British male' },
  { id: 'en-AU-NatashaNeural', name: 'Natasha · Australian female' },
  { id: 'en-AU-WilliamNeural', name: 'William · Australian male' },
  { id: 'en-CA-ClaraNeural', name: 'Clara · Canadian female' },
  { id: 'en-IN-NeerjaNeural', name: 'Neerja · Indian female' },
  { id: 'en-PH-RosaNeural', name: 'Rosa · Filipino female' },
  { id: 'en-PH-JamesNeural', name: 'James · Filipino male' },
];

export const DEFAULT_TTS_SETTINGS: TtsSettings = {
  engine: 'edge',
  builtinVoice: DEFAULT_BUILTIN_VOICE,
  edgeUrl: '',
  edgeVoice: DEFAULT_EDGE_VOICE,
  cloneUrl: DEFAULT_CLONE_URL,
  cloneApiKey: '',
  cloneVoice: 'woman',
  engineExplicit: false,
};

function builtinVoice(id: unknown): string {
  return typeof id === 'string' && BUILTIN_VOICES.some((voice) => voice.id === id) ? id : DEFAULT_BUILTIN_VOICE;
}

function isStaticEdgeUrl(url: string): boolean {
  return /(?:^|\.)github\.io\/edge-tts\/?$/i.test(url.trim());
}

export function loadTtsSettings(): TtsSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TTS_SETTINGS };
    const saved = JSON.parse(raw) as Record<string, unknown>;
    const legacyElevenLabs = saved.engine === 'elevenlabs';
    const savedUrl = typeof saved.cloneUrl === 'string' ? saved.cloneUrl.trim() : '';
    const cloneApiKey = typeof saved.cloneApiKey === 'string' ? saved.cloneApiKey : '';
    const engineExplicit = saved.engineExplicit === true;
    // Older builds defaulted to the clone engine, so a saved clone with the stock
    // localhost URL and no key means the reader never really chose it.
    const defaultClone = !savedUrl || savedUrl === DEFAULT_CLONE_URL;
    const engine: TtsEngine =
      saved.engine === 'device'
        ? 'device'
        : saved.engine === 'edge'
          ? 'edge'
          : saved.engine === 'clone'
            ? engineExplicit || !defaultClone || Boolean(cloneApiKey)
              ? 'clone'
              : 'builtin'
            : 'builtin';
    return {
      ...DEFAULT_TTS_SETTINGS,
      engine,
      engineExplicit,
      builtinVoice: builtinVoice(saved.builtinVoice),
      edgeUrl:
        typeof saved.edgeUrl === 'string' && !isStaticEdgeUrl(saved.edgeUrl) ? saved.edgeUrl : '',
      edgeVoice:
        typeof saved.edgeVoice === 'string' && EDGE_VOICES.some((voice) => voice.id === saved.edgeVoice)
          ? saved.edgeVoice
          : DEFAULT_EDGE_VOICE,
      cloneUrl: savedUrl || (legacyElevenLabs || saved.cloneUrl === undefined ? DEFAULT_CLONE_URL : ''),
      cloneApiKey,
      cloneVoice: typeof saved.cloneVoice === 'string' && saved.cloneVoice.trim() ? saved.cloneVoice : 'woman',
    };
  } catch {
    return { ...DEFAULT_TTS_SETTINGS };
  }
}

export function saveTtsSettings(settings: TtsSettings): void {
  const next = { ...settings, engineExplicit: true };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent<TtsSettings>('skyprep:tts', { detail: next }));
}

export function ttsConfigured(settings: TtsSettings): boolean {
  if (settings.engine === 'device' || settings.engine === 'builtin' || settings.engine === 'edge') return true;
  return Boolean(settings.cloneUrl.trim() && settings.cloneVoice.trim());
}

export function ttsEngineLabel(engine: TtsEngine): string {
  if (engine === 'edge') return 'Edge neural voice';
  if (engine === 'builtin') return 'Built-in studio voice';
  if (engine === 'clone') return 'Studio clone voice';
  return 'Device voices';
}

function trimBase(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function edgeBaseUrl(settings: Pick<TtsSettings, 'edgeUrl'>): string {
  const custom = trimBase(settings.edgeUrl);
  if (custom && !isStaticEdgeUrl(custom)) return custom;
  if (SUPABASE_URL) return `${trimBase(SUPABASE_URL)}/functions/v1/edge-tts`;
  if (typeof window !== 'undefined') {
    const { protocol, hostname, origin } = window.location;
    if (protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1')) {
      return `${origin}/edge-tts`;
    }
  }
  return PUBLIC_EDGE_URL;
}

async function fetchTts(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  timeoutMessage: string,
  failMessage: string,
  signal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', onAbort, { once: true });
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    throw new Error(controller.signal.aborted ? timeoutMessage : failMessage);
  } finally {
    globalThis.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function errorDetail(response: Response): Promise<string> {
  try {
    const text = await response.text();
    try {
      const data = JSON.parse(text) as { detail?: string | { message?: string }; message?: string; error?: string };
      const detail = data.detail;
      if (typeof detail === 'string') return detail;
      if (detail && typeof detail === 'object' && detail.message) return detail.message;
      return data.message || data.error || text.slice(0, 240);
    } catch {
      return text.slice(0, 240);
    }
  } catch {
    return '';
  }
}

export async function listTtsVoices(settings: TtsSettings): Promise<TtsVoice[]> {
  if (settings.engine === 'edge') return [...EDGE_VOICES];
  if (settings.engine === 'builtin') return [...BUILTIN_VOICES];
  if (settings.engine !== 'clone') return [];
  const base = trimBase(settings.cloneUrl);
  if (!base) throw new Error('Add the studio clone server URL in Settings first.');
  const key = settings.cloneApiKey.trim();
  const response = await fetchTts(
    `${base}/voices`,
    { headers: key ? { Authorization: `Bearer ${key}` } : {} },
    15_000,
    'The studio clone did not respond. Check that the tts-server proxy is running and the URL is correct.',
    'Could not reach the studio clone. Check that the tts-server proxy is running and the URL is correct.'
  );
  if (!response.ok) {
    const detail = await errorDetail(response);
    throw new Error(`Could not load clone voices (${response.status})${detail ? `: ${detail}` : ''}`);
  }
  const data = (await response.json()) as { voices?: Array<string | { id?: string; name?: string }> };
  return (data.voices ?? [])
    .map((voice) => {
      if (typeof voice === 'string') return { id: voice, name: voice };
      return { id: String(voice.id || voice.name || ''), name: String(voice.name || voice.id || '') };
    })
    .filter((voice) => voice.id);
}

const cache = new Map<string, Blob>();
const inFlight = new Map<string, Promise<Blob>>();
const MAX_CACHE = 12;
const AUDIO_DB = 'skyprep-tts-audio';
const AUDIO_STORE = 'audio';
const AUDIO_LIMIT = 40;
let audioDbPromise: Promise<IDBDatabase | null> | null = null;

function cacheKey(settings: TtsSettings, text: string): string {
  const voice =
    settings.engine === 'edge'
      ? settings.edgeVoice
      : settings.engine === 'builtin'
        ? settings.builtinVoice
        : settings.cloneVoice;
  const server = settings.engine === 'edge' ? edgeBaseUrl(settings) : trimBase(settings.cloneUrl);
  return `${settings.engine}:${server}:${voice}:${text}`;
}

function remember(key: string, blob: Blob): void {
  if (cache.size >= MAX_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, blob);
}

function openAudioDb(): Promise<IDBDatabase | null> {
  if (audioDbPromise) return audioDbPromise;
  audioDbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const request = indexedDB.open(AUDIO_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(AUDIO_STORE)) {
        const store = db.createObjectStore(AUDIO_STORE, { keyPath: 'key' });
        store.createIndex('createdAt', 'createdAt');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
  return audioDbPromise;
}

async function readDiskAudio(key: string): Promise<Blob | null> {
  const db = await openAudioDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const request = db.transaction(AUDIO_STORE, 'readonly').objectStore(AUDIO_STORE).get(key);
      request.onsuccess = () => {
        const value = request.result as { blob?: unknown } | undefined;
        resolve(value?.blob instanceof Blob ? value.blob : null);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeDiskAudio(key: string, blob: Blob): Promise<void> {
  const db = await openAudioDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(AUDIO_STORE, 'readwrite');
      tx.objectStore(AUDIO_STORE).put({ key, blob, createdAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
  try {
    const keys = await new Promise<IDBValidKey[]>((resolve) => {
      const request = db.transaction(AUDIO_STORE, 'readonly').objectStore(AUDIO_STORE).index('createdAt').getAllKeys();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve([]);
    });
    const extra = keys.length - AUDIO_LIMIT;
    if (extra > 0) {
      const tx = db.transaction(AUDIO_STORE, 'readwrite');
      for (const oldKey of keys.slice(0, extra)) tx.objectStore(AUDIO_STORE).delete(oldKey);
    }
  } catch {
    // Pruning is best-effort.
  }
}

export async function synthesizeSpeech(
  text: string,
  settings: TtsSettings,
  onProgress?: (message: string) => void,
  signal?: AbortSignal,
  allowFallback = true
): Promise<Blob> {
  const script = text.trim();
  if (!script) throw new Error('There is nothing to read yet.');
  if (settings.engine === 'device') throw new Error('Choose a studio voice in Settings to use this mode.');
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const key = cacheKey(settings, script);
  const cached = cache.get(key);
  if (cached) return cached;

  if (settings.engine === 'edge' || settings.engine === 'builtin') {
    const running = inFlight.get(key);
    if (running) return running;
    const disk = await readDiskAudio(key);
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (disk) {
      remember(key, disk);
      return disk;
    }
    const task = (async () => {
      if (settings.engine === 'edge') {
        const base = edgeBaseUrl(settings);
        onProgress?.('Preparing the Edge neural voice…');
        const response = await fetchTts(
          `${base}/generate`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: script, voice: settings.edgeVoice }),
          },
          25_000,
          'The Edge voice took too long to respond.',
          'Could not reach the Edge voice service.',
          signal
        );
        if (!response.ok) {
          const detail = await errorDetail(response);
          throw new Error(`Edge voice could not generate speech (${response.status})${detail ? `: ${detail}` : ''}`);
        }
        const blob = await response.blob();
        if (!blob.size) throw new Error('The Edge voice service returned an empty audio file.');
        remember(key, blob);
        void writeDiskAudio(key, blob);
        return blob;
      }
      const { synthesizeBuiltinSpeech } = await import('./kokoro');
      const blob = await synthesizeBuiltinSpeech(script, settings.builtinVoice, onProgress, signal);
      remember(key, blob);
      void writeDiskAudio(key, blob);
      return blob;
    })();
    inFlight.set(key, task);
    try {
      return await task;
    } catch (err) {
      if (settings.engine === 'edge' && allowFallback && !signal?.aborted) {
        onProgress?.('Edge voice is unavailable. Switching to the built-in voice…');
        return synthesizeSpeech(script, { ...settings, engine: 'builtin' }, onProgress, signal, false);
      }
      throw err;
    } finally {
      inFlight.delete(key);
    }
  }

  const base = trimBase(settings.cloneUrl);
  if (!base) throw new Error('Add the studio clone server URL in Settings first.');
  const apiKey = settings.cloneApiKey.trim();
  const response = await fetchTts(
    `${base}/generate`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({ text: script, target_voice: settings.cloneVoice }),
    },
    45_000,
    'The studio clone took too long to generate speech. Try again, or choose the built-in voice.',
    'Could not reach the studio clone. Check that the tts-server proxy is running and the URL is correct.',
    signal
  );
  if (!response.ok) {
    const detail = await errorDetail(response);
    throw new Error(`The studio clone could not generate speech (${response.status})${detail ? `: ${detail}` : ''}`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = (await response.json()) as { audio_url?: string; url?: string; audio?: string };
    const audioUrl = data.audio_url || data.url || data.audio;
    if (!audioUrl) throw new Error('The studio clone did not return an audio file.');
    const resolvedAudioUrl = new URL(audioUrl, `${base}/`).toString();
    const audioResponse = await fetchTts(
      resolvedAudioUrl,
      {},
      30_000,
      'The generated audio took too long to download. Try again.',
      'The generated audio file could not be downloaded.',
      signal
    );
    if (!audioResponse.ok) throw new Error('The generated audio file could not be downloaded.');
    const blob = await audioResponse.blob();
    remember(key, blob);
    return blob;
  }

  const blob = await response.blob();
  remember(key, blob);
  return blob;
}

let warmKey = '';
let warmUntil = 0;
let warmPromise: Promise<void> | null = null;

/** Warms the selected studio engine so the first Listen does not pay the cold-start cost. */
export function warmTts(settings: TtsSettings): Promise<void> {
  if (settings.engine === 'builtin') {
    return preloadBuiltinVoice(undefined, [settings.builtinVoice]).catch(() => {});
  }
  if (settings.engine !== 'edge') return Promise.resolve();
  const base = edgeBaseUrl(settings);
  if (warmKey === base && Date.now() < warmUntil) return Promise.resolve();
  if (warmPromise) return warmPromise;
  warmKey = base;
  warmPromise = fetchTts(
    `${base}/health`,
    { method: 'GET' },
    8_000,
    'The Edge voice service took too long to warm up.',
    'Could not reach the Edge voice service.'
  )
    .then((response) => {
      if (!response.ok) throw new Error('The Edge voice service is not ready.');
    })
    .catch(() => {})
    .finally(() => {
      warmUntil = Date.now() + 5 * 60_000;
      warmPromise = null;
    });
  return warmPromise;
}

export async function testTts(settings: TtsSettings, onProgress?: (message: string) => void): Promise<string> {
  if (settings.engine === 'device') return 'Device voices are selected.';
  const blob = await synthesizeSpeech(
    'This is a studio voice test. Every question will be read in a clear, natural voice.',
    settings,
    onProgress,
    undefined,
    false
  );
  const size = Math.max(1, Math.round(blob.size / 1024));
  if (settings.engine === 'edge') return `Edge neural voice is ready. Generated ${size} KB of audio.`;
  if (settings.engine === 'builtin') return `Built-in voice is ready. Generated ${size} KB of audio on this device.`;
  return `Studio clone is ready. Generated ${size} KB of audio.`;
}
