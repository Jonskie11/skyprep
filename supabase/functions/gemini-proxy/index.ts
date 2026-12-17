import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta';
const FALLBACK_MODELS = [
  'gemini-3.8-flash',
  'gemini-flash-latest',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
];
const NON_TEXT_MODEL = /(embedding|aqa|imagen|veo|tts|audio|image|video|live)/i;
let modelCache: { key: string; at: number; models: string[] } | null = null;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface ProxyMessage {
  role?: 'user' | 'assistant';
  content?: string;
  images?: Array<{ mime?: string; data?: string }>;
}

interface ProxyBody {
  model?: string;
  system?: string;
  messages?: ProxyMessage[];
  json?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  videoUrl?: string;
  timeoutMs?: number;
  listModels?: boolean;
}

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function errorMessage(payload: unknown): string {
  const data = payload as { error?: { message?: string }; message?: string } | null;
  return data?.error?.message ?? data?.message ?? '';
}

function textFrom(payload: unknown): string {
  const data = payload as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  } | null;
  return (data?.candidates?.[0]?.content?.parts ?? [])
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('')
    .trim();
}

function geminiContents(body: ProxyBody) {
  let attachedVideo = false;
  return (body.messages ?? [])
    .filter((message) => String(message.content ?? '').trim() || message.images?.length)
    .map((message) => {
      const parts: Array<Record<string, unknown>> = [];
      if (body.videoUrl && !attachedVideo && message.role !== 'assistant') {
        parts.push({ fileData: { fileUri: body.videoUrl } });
        attachedVideo = true;
      }
      if (message.content?.trim()) parts.push({ text: message.content.trim() });
      for (const image of (message.images ?? []).slice(0, 4)) {
        if (image.mime && image.data) {
          parts.push({ inlineData: { mimeType: image.mime, data: image.data } });
        }
      }
      return { role: message.role === 'assistant' ? 'model' : 'user', parts };
    });
}

async function availableModels(apiKey: string): Promise<string[]> {
  const now = Date.now();
  if (modelCache && modelCache.key === apiKey && now - modelCache.at < 10 * 60_000) {
    return modelCache.models;
  }
  try {
    const upstream = await fetch(`${GEMINI_URL}/models?key=${encodeURIComponent(apiKey)}&pageSize=1000`);
    if (!upstream.ok) return [];
    const data = (await upstream.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const models = (data.models ?? [])
      .map((model) => String(model.name ?? '').replace(/^models\//, ''))
      .filter((name) => /^gemini/i.test(name) && !NON_TEXT_MODEL.test(name))
      .filter((name) => {
        const methods = data.models?.find((model) => String(model.name ?? '').replace(/^models\//, '') === name)?.supportedGenerationMethods;
        return !methods || methods.includes('generateContent');
      });
    const ordered = [
      ...models.filter((name) => /flash/i.test(name)),
      ...models.filter((name) => !/flash/i.test(name)),
    ];
    modelCache = { key: apiKey, at: now, models: ordered };
    return ordered;
  } catch {
    return [];
  }
}

async function generate(model: string, apiKey: string, body: ProxyBody, useThinking: boolean) {
  const maxOutputTokens = Math.min(Math.max(Number(body.maxOutputTokens) || 2048, 512), 32768);
  const generationConfig: Record<string, unknown> = {
    temperature: typeof body.temperature === 'number' ? body.temperature : 0.6,
    maxOutputTokens,
  };
  if (body.json) generationConfig.responseMimeType = 'application/json';
  if (useThinking && /flash/i.test(model)) generationConfig.thinkingConfig = { thinkingBudget: 0 };

  const timeoutMs = Math.min(Math.max(Number(body.timeoutMs) || 90_000, 15_000), 300_000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${GEMINI_URL}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        ...(body.system ? { systemInstruction: { parts: [{ text: body.system }] } } : {}),
        contents: geminiContents(body),
        generationConfig,
      }),
    });
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(apiKey: string, body: ProxyBody): Promise<{ text: string; model: string }> {
  const selected = String(body.model ?? '').replace(/^models\//, '').trim();
  const discovered = await availableModels(apiKey);
  const selectedAvailable = !discovered.length || discovered.includes(selected);
  const discoveredFlash = discovered.filter((name) => /flash/i.test(name)).slice(0, 4);
  const candidates = [
    ...new Set([
      selectedAvailable ? selected : '',
      ...discoveredFlash,
      ...FALLBACK_MODELS,
    ].filter(Boolean)),
  ].slice(0, 8);
  let lastError = 'Gemini did not return an answer.';

  for (const model of candidates) {
    let upstream = await generate(model, apiKey, body, true);
    if (upstream.status === 400) {
      // Some aliases reject thinkingConfig even though they accept generateContent.
      upstream = await generate(model, apiKey, body, false);
    }
    if (!upstream.ok) {
      let detail = '';
      try {
        detail = errorMessage(await upstream.json());
      } catch {
        // ignore malformed upstream errors
      }
      lastError = `Gemini ${model} failed (${upstream.status})${detail ? `: ${detail}` : ''}`;
      if ([401, 403, 404, 429, 500, 502, 503, 504].includes(upstream.status)) continue;
      if (/not found|not supported|does not exist|invalid model|unknown model/i.test(detail)) continue;
      throw new Error(lastError);
    }
    const data = await upstream.json();
    const text = textFrom(data);
    if (text) return { text, model };
    lastError = `Gemini ${model} returned no text.`;
  }
  throw new Error(lastError);
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (request.method !== 'POST') return response({ error: 'Use POST.' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const geminiKey = Deno.env.get('GEMINI_API_KEY');
  if (!supabaseUrl || !anonKey) return response({ error: 'Supabase function is not configured.' }, 500);
  if (!geminiKey) return response({ error: 'GEMINI_API_KEY is not set on this project.' }, 500);

  const authorization = request.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) return response({ error: 'Sign in to use SkyPrep AI.' }, 401);
  const token = authorization.slice('Bearer '.length).trim();
  if (!token) return response({ error: 'Sign in to use SkyPrep AI.' }, 401);

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Pass the user JWT explicitly; getUser() without it looks for a stored session.
  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authData.user) return response({ error: 'Your session expired. Sign in again.' }, 401);

  let body: ProxyBody;
  try {
    body = await request.json();
  } catch {
    return response({ error: 'Send a JSON request body.' }, 400);
  }
  if (body.listModels) {
    try {
      return response({ models: await availableModels(geminiKey) });
    } catch (error) {
      return response({ error: error instanceof Error ? error.message : 'Could not list models.' }, 502);
    }
  }
  if (!Array.isArray(body.messages) || !body.messages.length) {
    return response({ error: 'A message is required.' }, 400);
  }

  try {
    const result = await callGemini(geminiKey, body);
    return response(result);
  } catch (error) {
    return response({ error: error instanceof Error ? error.message : 'SkyPrep AI failed.' }, 502);
  }
});
