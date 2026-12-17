import { EdgeTTS } from 'npm:@andresaya/edge-tts@1.9.1';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const VOICES = [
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

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function validVoice(voice: string): boolean {
  return /^[A-Za-z]{2,3}-[A-Za-z0-9-]+Neural$/.test(voice);
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });

  const path = new URL(request.url).pathname;
  if (request.method === 'GET' && (path.endsWith('/health') || path.endsWith('/edge-tts'))) {
    return json(200, { ok: true, service: 'skyprep-edge-tts' });
  }
  if (request.method === 'GET' && path.endsWith('/voices')) {
    return json(200, { voices: VOICES });
  }
  if (request.method !== 'POST') return json(405, { detail: 'Use POST /generate.' });

  try {
    const payload = (await request.json()) as { text?: unknown; voice?: unknown };
    const text = typeof payload.text === 'string' ? payload.text.trim() : '';
    const voice = typeof payload.voice === 'string' && payload.voice.trim()
      ? payload.voice.trim()
      : 'en-US-AriaNeural';
    if (!text) return json(400, { detail: 'Text is required.' });
    if (text.length > 8000) return json(400, { detail: 'Keep text under 8000 characters.' });
    if (!validVoice(voice)) return json(400, { detail: 'That voice name is not valid.' });

    const tts = new EdgeTTS();
    const result = await tts.generate(text, voice, {
      outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
    });
    if (!result.audio?.length) return json(502, { detail: 'Microsoft returned no audio.' });

    const audio = new Uint8Array(result.audio.byteLength);
    audio.set(result.audio);
    return new Response(audio.buffer, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return json(502, {
      detail: error instanceof Error ? error.message : 'The Edge voice service failed.',
    });
  }
});
