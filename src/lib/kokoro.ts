import wasmAsset from '../vendor/ort/ort-wasm-simd-threaded.jsep.wasm?url';
import mjsAsset from '../vendor/ort/ort-wasm-simd-threaded.jsep.mjs?url';
import type { TtsVoice } from './tts';

const BASE = import.meta.env.BASE_URL;

export const BUILTIN_MODEL_PATH = `${BASE}models/kokoro`;
export const BUILTIN_VOICES: TtsVoice[] = [
  { id: 'af_heart', name: 'Heart · warm American female' },
  { id: 'af_bella', name: 'Bella · bright American female' },
  { id: 'am_michael', name: 'Michael · calm American male' },
  { id: 'bf_emma', name: 'Emma · soft British female' },
];

const STALL_TIMEOUT_MS = 120_000;
const PRELOAD_TIMEOUT_MS = 5 * 60_000;

type Progress = (message: string) => void;
type AudioResult = { audio: Float32Array; samplingRate: number };
type WorkerMessage =
  | { type: 'progress'; id: number; message: string }
  | { type: 'preloaded'; id: number }
  | { type: 'result'; id: number; audio: Float32Array; samplingRate: number }
  | { type: 'error'; id: number; message: string };

interface PendingRequest {
  resolve: (result: AudioResult) => void;
  reject: (error: Error) => void;
  onProgress?: Progress;
  timer: number;
  timeoutMs: number;
  cleanup?: () => void;
}

let worker: Worker | null = null;
let requestId = 0;
const pending = new Map<number, PendingRequest>();

function absolute(url: string): string {
  return new URL(url, window.location.href).href;
}

function failAll(error: Error): void {
  for (const request of pending.values()) {
    window.clearTimeout(request.timer);
    request.cleanup?.();
    request.reject(error);
  }
  pending.clear();
}

function armTimeout(id: number): void {
  const request = pending.get(id);
  if (!request) return;
  window.clearTimeout(request.timer);
  request.timer = window.setTimeout(() => {
    pending.delete(id);
    worker?.terminate();
    worker = null;
    failAll(new Error('The built-in voice stopped responding. Try again, or choose device voices.'));
  }, request.timeoutMs);
}

function ensureWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/kokoro.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
    const message = event.data;
    const request = pending.get(message.id);
    if (!request) return;
    if (message.type === 'progress') {
      armTimeout(message.id);
      request.onProgress?.(message.message);
      return;
    }
    window.clearTimeout(request.timer);
    pending.delete(message.id);
    request.cleanup?.();
    if (message.type === 'preloaded') {
      request.resolve({ audio: new Float32Array(0), samplingRate: 0 });
    } else if (message.type === 'result') {
      request.resolve({ audio: message.audio, samplingRate: message.samplingRate });
    } else {
      request.reject(new Error(message.message));
    }
  };
  worker.onerror = (event) => {
    failAll(new Error(event.message || 'The built-in voice could not start.'));
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function wavBlob(audio: Float32Array, samplingRate: number): Blob {
  const samples = audio.length;
  const buffer = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(buffer);
  const write = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i));
  };
  write(0, 'RIFF');
  view.setUint32(4, 36 + samples * 2, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, samplingRate, true);
  view.setUint32(28, samplingRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i += 1) {
    const sample = Math.max(-1, Math.min(1, audio[i]));
    view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

let preloadPromise: Promise<void> | null = null;
let preloadInFlight = false;

/** Loads the neural model and selected voice without generating audio, so the first Listen starts fast. */
export function preloadBuiltinVoice(onProgress?: Progress, voiceIds?: string[]): Promise<void> {
  if (preloadPromise) return preloadPromise;
  const id = ++requestId;
  const requested = (voiceIds ?? BUILTIN_VOICES.map((voice) => voice.id)).filter((voiceId) =>
    BUILTIN_VOICES.some((voice) => voice.id === voiceId)
  );
  preloadInFlight = true;
  preloadPromise = new Promise<AudioResult>((resolve, reject) => {
    pending.set(id, {
      resolve: () => resolve({ audio: new Float32Array(0), samplingRate: 0 }),
      reject,
      onProgress,
      timer: 0,
      timeoutMs: PRELOAD_TIMEOUT_MS,
      cleanup: () => {},
    });
    ensureWorker().postMessage({
      type: 'preload',
      id,
      voices: requested.length ? requested : [BUILTIN_VOICES[0].id],
      modelBase: absolute(`${BASE}models/`),
      wasmUrl: absolute(wasmAsset),
      mjsUrl: absolute(mjsAsset),
    });
    armTimeout(id);
  })
    .then(() => {
      preloadInFlight = false;
    })
    .catch((error) => {
      preloadInFlight = false;
      preloadPromise = null;
      throw error;
    });
  return preloadPromise;
}

export async function synthesizeBuiltinSpeech(
  text: string,
  voice: string,
  onProgress?: Progress,
  signal?: AbortSignal
): Promise<Blob> {
  const id = ++requestId;
  const result = await new Promise<AudioResult>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    let settled = false;
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
    };
    const settle = (run: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      run();
    };
    const onAbort = () => {
      const request = pending.get(id);
      if (request) {
        window.clearTimeout(request.timer);
        pending.delete(id);
      }
      worker?.postMessage({ type: 'cancel', id });
      settle(() => reject(new DOMException('Aborted', 'AbortError')));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    pending.set(id, {
      resolve: (value) => settle(() => resolve(value)),
      reject: (error) => settle(() => reject(error)),
      onProgress,
      timer: 0,
      timeoutMs: preloadInFlight ? PRELOAD_TIMEOUT_MS : STALL_TIMEOUT_MS,
      cleanup,
    });
    ensureWorker().postMessage({
      type: 'synthesize',
      id,
      text,
      voice,
      modelBase: absolute(`${BASE}models/`),
      wasmUrl: absolute(wasmAsset),
      mjsUrl: absolute(mjsAsset),
    });
    armTimeout(id);
  });
  return wavBlob(result.audio, result.samplingRate);
}
