import { spawn } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const APK_FILE = fileURLToPath(new URL('./release/SkyPrep.apk', import.meta.url));
const DESKTOP_ZIP = fileURLToPath(new URL('./release/SkyPrep-Desktop-win64.zip', import.meta.url));
const DESKTOP_ZIP_X86 = fileURLToPath(new URL('./release/SkyPrep-Desktop-win32.zip', import.meta.url));
const EDGE_SCRIPT = fileURLToPath(new URL('./tts-server/edge_tts_once.py', import.meta.url));
const APP_VERSION = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version as string;

const EDGE_VOICES = [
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

function edgeCors(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
}

function edgeJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = Buffer.from(JSON.stringify(payload));
  res.statusCode = status;
  edgeCors(res);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Length', String(body.length));
  res.end(body);
}

function readJsonBody(req: IncomingMessage, limit = 1_000_000): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Request body is too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Send a valid JSON body.'));
      }
    });
    req.on('error', reject);
  });
}

function runEdgeTts(text: string, voice: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
    const child = spawn(python, [EDGE_SCRIPT], { stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks: Buffer[] = [];
    let stderr = '';
    let finished = false;
    const finish = (error?: Error, audio?: Buffer) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(audio ?? Buffer.alloc(0));
    };
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      finish(new Error('The Edge voice service took too long to respond.'));
    }, 45_000);
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString('utf8')}`.slice(-4000);
    });
    child.on('error', (error) => finish(error));
    child.on('close', (code) => {
      if (code === 0 && chunks.length) finish(undefined, Buffer.concat(chunks));
      else finish(new Error(stderr.trim() || `Edge voice exited with code ${code ?? 'unknown'}.`));
    });
    child.stdin.on('error', () => undefined);
    child.stdin.end(JSON.stringify({ text, voice }));
  });
}

async function handleEdgeVoice(req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> {
  const path = req.url?.split('?')[0] ?? '';
  if (!path.startsWith('/edge-tts')) return next();
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    edgeCors(res);
    res.end();
    return;
  }
  if (req.method === 'GET' && path === '/edge-tts/health') {
    edgeJson(res, 200, { ok: true, service: 'skyprep-edge-tts' });
    return;
  }
  if (req.method === 'GET' && path === '/edge-tts/voices') {
    edgeJson(res, 200, { voices: EDGE_VOICES });
    return;
  }
  if (req.method !== 'POST' || path !== '/edge-tts/generate') {
    edgeJson(res, 404, { detail: 'Not found.' });
    return;
  }
  try {
    const payload = (await readJsonBody(req)) as { text?: unknown; voice?: unknown };
    const text = typeof payload.text === 'string' ? payload.text.trim() : '';
    const voice = typeof payload.voice === 'string' && payload.voice.trim()
      ? payload.voice.trim()
      : 'en-US-AriaNeural';
    if (!text) {
      edgeJson(res, 400, { detail: 'Text is required.' });
      return;
    }
    if (text.length > 8000) {
      edgeJson(res, 400, { detail: 'Keep text under 8000 characters.' });
      return;
    }
    if (!/^[A-Za-z]{2,3}-[A-Za-z0-9-]+Neural$/.test(voice)) {
      edgeJson(res, 400, { detail: 'That voice name is not valid.' });
      return;
    }
    const audio = await runEdgeTts(text, voice);
    if (!audio.length) {
      edgeJson(res, 502, { detail: 'Microsoft returned no audio.' });
      return;
    }
    res.statusCode = 200;
    edgeCors(res);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', String(audio.length));
    res.setHeader('Cache-Control', 'no-store');
    res.end(audio);
  } catch (error) {
    edgeJson(res, 502, {
      detail: error instanceof Error ? error.message : 'The Edge voice service failed.',
    });
  }
}

const edgeVoice: Plugin = {
  name: 'skyprep-edge-voice',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      void handleEdgeVoice(req, res, next);
    });
  },
  configurePreviewServer(server) {
    server.middlewares.use((req, res, next) => {
      void handleEdgeVoice(req, res, next);
    });
  },
};

const apkHeaders: Plugin = {
  name: 'apk-headers',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url?.split('?')[0].endsWith('.apk')) {
        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
        res.setHeader('Content-Disposition', 'attachment; filename="SkyPrep.apk"');
      }
      next();
    });
  },
};

const apkDownload: Plugin = {
  name: 'apk-download',
  configureServer(server) {
    server.middlewares.use(serveApk);
  },
  configurePreviewServer(server) {
    server.middlewares.use(serveApk);
  },
};

function serveApk(req: { url?: string }, res: any, next: () => void) {
  if (req.url?.split('?')[0] !== '/download/SkyPrep.apk') return next();
  if (!existsSync(APK_FILE)) {
    res.statusCode = 404;
    res.end('APK is not built yet.');
    return;
  }
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', 'attachment; filename="SkyPrep.apk"');
  res.setHeader('Content-Length', String(statSync(APK_FILE).size));
  createReadStream(APK_FILE).pipe(res);
}

function serveZip(res: any, file: string, filename: string) {
  if (!existsSync(file)) {
    res.statusCode = 404;
    res.end('Desktop build is not packaged yet.');
    return;
  }
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Length', String(statSync(file).size));
  createReadStream(file).pipe(res);
}

function serveDesktopZip(req: { url?: string }, res: any, next: () => void) {
  const path = req.url?.split('?')[0];
  if (path === '/download/SkyPrep-Desktop.zip') return serveZip(res, DESKTOP_ZIP, 'SkyPrep-Desktop-win64.zip');
  if (path === '/download/SkyPrep-Desktop-win32.zip') return serveZip(res, DESKTOP_ZIP_X86, 'SkyPrep-Desktop-win32.zip');
  next();
}

const desktopZip: Plugin = {
  name: 'desktop-zip',
  configureServer(server) {
    server.middlewares.use(serveDesktopZip);
  },
  configurePreviewServer(server) {
    server.middlewares.use(serveDesktopZip);
  },
};

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  plugins: [react(), edgeVoice, apkHeaders, apkDownload, desktopZip],
  build: {
    manifest: 'manifest.json',
  },
  server: {
    host: '0.0.0.0',
    port: 12000,
    strictPort: true,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 12000,
    strictPort: true,
    allowedHosts: true,
  },
});
