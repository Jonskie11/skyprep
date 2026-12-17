/// <reference lib="webworker" />
import { KokoroTTS } from 'kokoro-js';
import { env } from '@huggingface/transformers';

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const HF_VOICE_BASE = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/';

interface ModelRequest {
  modelBase: string;
  wasmUrl: string;
  mjsUrl: string;
}

interface SynthRequest extends ModelRequest {
  type: 'synthesize';
  id: number;
  text: string;
  voice: string;
}

interface PreloadRequest extends ModelRequest {
  type: 'preload';
  id: number;
  voices: string[];
}

interface CancelRequest {
  type: 'cancel';
  id: number;
}

let tts: KokoroTTS | null = null;
let loadedModelBase = '';
let activeId = 0;
let voiceFetchPatched = false;
let queue: Promise<void> = Promise.resolve();
const cancelled = new Set<number>();

function isCancelled(id: number): boolean {
  if (!cancelled.has(id)) return false;
  cancelled.delete(id);
  return true;
}

function patchVoiceFetch(modelBase: string): void {
  if (voiceFetchPatched) return;
  voiceFetchPatched = true;
  const original = globalThis.fetch.bind(globalThis);
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString();
    if (url.startsWith(HF_VOICE_BASE)) {
      const file = url.slice(HF_VOICE_BASE.length);
      return original(`${modelBase}kokoro/voices/${file}`, init);
    }
    return original(input, init);
  }) as typeof fetch;
}

async function hasWebGpu(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
  if (!gpu) return false;
  try {
    return Boolean(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

async function loadModel(request: ModelRequest): Promise<KokoroTTS> {
  if (tts) return tts;
  patchVoiceFetch(request.modelBase);
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = request.modelBase;
  const wasm = env.backends.onnx.wasm;
  if (wasm) {
    wasm.wasmPaths = { wasm: request.wasmUrl, mjs: request.mjsUrl };
    wasm.numThreads = 1;
  }
  loadedModelBase = request.modelBase;

  const progress_callback = (progress: { status?: string; progress?: number }) => {
    if (progress.status === 'progress' && typeof progress.progress === 'number') {
      ctx.postMessage({
        type: 'progress',
        id: activeId,
        message: `Loading the built-in voice model… ${Math.round(progress.progress)}%`,
      });
    }
  };

  const devices: Array<'webgpu' | 'wasm'> = (await hasWebGpu()) ? ['webgpu', 'wasm'] : ['wasm'];
  let lastError: unknown = null;
  for (const device of devices) {
    try {
      tts = await KokoroTTS.from_pretrained('kokoro', { dtype: 'q8', device, progress_callback });
      return tts;
    } catch (error) {
      lastError = error;
      if (device === 'webgpu') {
        ctx.postMessage({
          type: 'progress',
          id: activeId,
          message: 'GPU voice unavailable. Starting the CPU voice instead…',
        });
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('The built-in voice could not start.');
}

function splitForSpeech(text: string, max = 400): string[] {
  const sentences = text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]*/g) ?? [text];
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    const next = `${current} ${sentence}`.trim();
    if (next.length > max && current) {
      chunks.push(current);
      current = sentence.trim();
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function preload(request: PreloadRequest): Promise<void> {
  activeId = request.id;
  if (loadedModelBase && loadedModelBase !== request.modelBase) {
    tts = null;
    loadedModelBase = '';
    voiceFetchPatched = false;
  }
  await loadModel(request);
  const voices = request.voices ?? [];
  for (let index = 0; index < voices.length; index += 1) {
    ctx.postMessage({
      type: 'progress',
      id: request.id,
      message: `Caching neural voices… ${index + 1}/${voices.length}`,
    });
    try {
      const response = await fetch(`${request.modelBase}kokoro/voices/${voices[index]}.bin`);
      if (response.ok) await response.arrayBuffer();
    } catch {
      // A voice that cannot be cached now loads on demand.
    }
  }
  ctx.postMessage({ type: 'preloaded', id: request.id });
}

async function synthesize(request: SynthRequest): Promise<void> {
  activeId = request.id;
  if (isCancelled(request.id)) return;
  if (loadedModelBase && loadedModelBase !== request.modelBase) {
    tts = null;
    loadedModelBase = '';
    voiceFetchPatched = false;
  }
  const model = await loadModel(request);
  if (isCancelled(request.id)) return;
  ctx.postMessage({ type: 'progress', id: request.id, message: 'Voice model ready. Generating the first sentence…' });
  const chunks = splitForSpeech(request.text);
  const parts: Float32Array[] = [];
  let sampleRate = 24000;
  for (let i = 0; i < chunks.length; i += 1) {
    if (isCancelled(request.id)) return;
    ctx.postMessage({
      type: 'progress',
      id: request.id,
      message: `Generating audio on this device… ${i + 1}/${chunks.length}`,
    });
    const audio = await model.generate(chunks[i], { voice: request.voice as never });
    if (isCancelled(request.id)) return;
    parts.push(audio.audio);
    sampleRate = audio.sampling_rate;
  }
  if (!parts.length) throw new Error('The built-in voice could not generate audio.');

  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const merged = new Float32Array(total);
  let offset = 0;
  for (const part of parts) {
    merged.set(part, offset);
    offset += part.length;
  }
  ctx.postMessage({ type: 'result', id: request.id, audio: merged, samplingRate: sampleRate }, [merged.buffer]);
}

ctx.onmessage = (event: MessageEvent<SynthRequest | PreloadRequest | CancelRequest>) => {
  const request = event.data;
  if (request.type === 'cancel') {
    cancelled.add(request.id);
    return;
  }
  if (request.type === 'preload') {
    queue = queue.then(() => preload(request)).catch((error) => {
      ctx.postMessage({
        type: 'error',
        id: request.id,
        message: error instanceof Error ? error.message : 'The built-in voice could not be loaded.',
      });
    });
    return;
  }
  if (request.type !== 'synthesize') return;
  queue = queue.then(() => synthesize(request)).catch((error) => {
    if (cancelled.delete(request.id)) return;
    ctx.postMessage({
      type: 'error',
      id: request.id,
      message: error instanceof Error ? error.message : 'The built-in voice could not generate audio.',
    });
  });
};
