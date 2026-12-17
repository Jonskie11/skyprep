import type { MLCEngineInterface } from '@mlc-ai/web-llm';

export const WEBLLM_MODELS = [
  'Llama-3.2-1B-Instruct-q4f32_1-MLC',
  'Llama-3.2-3B-Instruct-q4f32_1-MLC',
  'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
  'Phi-3.5-mini-instruct-q4f32_1-MLC',
  'gemma-2-2b-it-q4f32_1-MLC',
];

let engine: MLCEngineInterface | null = null;
let engineModel = '';
let enginePromise: Promise<MLCEngineInterface> | null = null;
let enginePromiseModel = '';
let progressListener: ((message: string) => void) | null = null;
let webGpuBroken = false;
let cpuEngine: import('@wllama/wllama').Wllama | null = null;
let cpuModel = '';
let cpuPromise: Promise<import('@wllama/wllama').Wllama> | null = null;
let cpuPromiseModel = '';

const CPU_MODELS: Record<string, { repo: string; file: string }> = {
  'Llama-3.2-1B-Instruct-q4f32_1-MLC': {
    repo: 'bartowski/Llama-3.2-1B-Instruct-GGUF',
    file: 'Llama-3.2-1B-Instruct-Q4_K_M.gguf',
  },
  'Llama-3.2-3B-Instruct-q4f32_1-MLC': {
    repo: 'bartowski/Llama-3.2-3B-Instruct-GGUF',
    file: 'Llama-3.2-3B-Instruct-Q4_K_M.gguf',
  },
  'Qwen2.5-1.5B-Instruct-q4f32_1-MLC': {
    repo: 'bartowski/Qwen2.5-1.5B-Instruct-GGUF',
    file: 'Qwen2.5-1.5B-Instruct-Q4_K_M.gguf',
  },
  'Phi-3.5-mini-instruct-q4f32_1-MLC': {
    repo: 'bartowski/Phi-3.5-mini-instruct-GGUF',
    file: 'Phi-3.5-mini-instruct-Q4_K_M.gguf',
  },
  'gemma-2-2b-it-q4f32_1-MLC': {
    repo: 'bartowski/gemma-2-2b-it-GGUF',
    file: 'gemma-2-2b-it-Q4_K_M.gguf',
  },
};

export function setLocalAiProgressListener(listener: ((message: string) => void) | null) {
  progressListener = listener;
}

function report(message: string) {
  progressListener?.(message);
}

export function hasWebGpu(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}

async function loadEngine(model: string): Promise<MLCEngineInterface> {
  if (!hasWebGpu() || webGpuBroken) {
    throw new Error('WebGPU is not available on this device.');
  }
  if (engine && engineModel === model) return engine;
  if (enginePromise && enginePromiseModel === model) return enginePromise;
  const pending = (async () => {
    report('Loading the open-source AI runtime…');
    const { CreateMLCEngine } = await import('@mlc-ai/web-llm');
    const created = await CreateMLCEngine(model, {
      initProgressCallback: (progress) => {
        const text = typeof progress?.text === 'string' ? progress.text : '';
        if (text) report(text);
      },
    });
    engine = created;
    engineModel = model;
    report('Open-source AI is ready.');
    return created;
  })();
  enginePromise = pending;
  enginePromiseModel = model;
  try {
    return await pending;
  } catch (error) {
    engine = null;
    engineModel = '';
    throw error;
  } finally {
    if (enginePromise === pending) {
      enginePromise = null;
      enginePromiseModel = '';
    }
  }
}

async function loadCpuEngine(model: string) {
  const source = CPU_MODELS[model] ?? CPU_MODELS[WEBLLM_MODELS[0]];
  if (cpuEngine && cpuModel === source.file) return cpuEngine;
  if (cpuPromise && cpuPromiseModel === source.file) return cpuPromise;
  const pending = (async () => {
    report('WebGPU is unavailable. Starting the CPU engine…');
    const [{ Wllama }, { default: WasmFromCDN }] = await Promise.all([
      import('@wllama/wllama'),
      import('@wllama/wllama/esm/wasm-from-cdn.js'),
    ]);
    const instance = new Wllama(WasmFromCDN);
    const params = {
      n_ctx: 4096,
      n_threads: 1,
      n_gpu_layers: 0,
      progressCallback: ({ loaded, total }: { loaded: number; total: number }) => {
        if (total > 0) {
          report(`Downloading the built-in model… ${Math.round((loaded / total) * 100)}%`);
        }
      },
    };
    try {
      const url = `https://huggingface.co/${source.repo}/resolve/main/${source.file}`;
      // Load an already-downloaded model as a Blob. Wllama's OPFS sync-access
      // reader keeps a file handle open and breaks when another tab or a
      // previous failed load still holds one.
      const cached = await instance.cacheManager.open(url).catch(() => null);
      if (cached && cached.size > 0) {
        report('Using the model already downloaded on this device…');
        // Copy the file into a plain Blob so Wllama does not reuse its OPFS
        // sync-access reader for it. That reader fails when another tab or a
        // previous load still has the same cache file open.
        await instance.loadModel([new Blob([cached], { type: 'application/octet-stream' })], params);
      } else {
        await instance.loadModelFromHF(source, params);
      }
      cpuEngine = instance;
      cpuModel = source.file;
      report('Open-source AI is ready (CPU mode).');
      return instance;
    } catch (error) {
      await instance.exit().catch(() => undefined);
      const message = error instanceof Error ? error.message : String(error);
      if (/createSyncAccessHandle|Access Handles cannot be created/i.test(message)) {
        throw new Error(
          'The downloaded AI model is locked by another SkyPrep tab or a previous download. Close other SkyPrep tabs, then try again.'
        );
      }
      throw error;
    }
  })();
  cpuPromise = pending;
  cpuPromiseModel = source.file;
  try {
    return await pending;
  } finally {
    if (cpuPromise === pending) {
      cpuPromise = null;
      cpuPromiseModel = '';
    }
  }
}

export interface LocalAiOptions {
  model: string;
  system?: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  json?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
}

export async function localAiChat(options: LocalAiOptions): Promise<string> {
  const model = (options.model || WEBLLM_MODELS[0]).trim();
  const messages = [
    ...(options.system ? [{ role: 'system' as const, content: options.system }] : []),
    ...options.messages
      .filter((message) => message.content.trim())
      .map((message) => ({ role: message.role, content: message.content.trim() })),
  ];
  if (options.json) {
    messages.push({
      role: 'system',
      content: 'Return valid JSON only. Do not wrap it in markdown fences and do not add commentary.',
    });
  }

  try {
    const loaded = await loadEngine(model);
    const completion = await loaded.chat.completions.create({
      messages,
      temperature: options.temperature ?? 0.6,
      max_tokens: options.maxOutputTokens ?? 1600,
      stream: false,
    });
    const text = completion.choices?.[0]?.message?.content;
    if (text && typeof text === 'string') {
      report('');
      return text.trim();
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/webgpu|requestadapter|gpu adapter|device lost|shader-f16|storage buffer/i.test(message)) {
      webGpuBroken = true;
    }
    report('WebGPU could not start. Switching to the CPU model…');
  }

  const cpu = await loadCpuEngine(model);
  const completion = await cpu.createChatCompletion({
    messages,
    temperature: options.temperature ?? 0.6,
    max_tokens: options.maxOutputTokens ?? 1200,
    ...(options.json ? { response_format: { type: 'json_object' as const } } : {}),
  });
  const text = completion.choices?.[0]?.message?.content;
  if (!text || typeof text !== 'string') throw new Error('The local AI returned an empty response.');
  report('');
  return text.trim();
}
