# SkyPrep voice studio

SkyPrep uses **Microsoft Edge neural voices** by default. The web app ships a small Vite middleware
at `/edge-tts` that calls the free Edge speech service. Install the Python dependency once on the
machine that runs the app:

```bash
python3 -m pip install -r tts-server/requirements.txt
```

The middleware starts the helper automatically; no separate voice server is required for the web app.

## Run the Edge voice server yourself

```bash
pip install -r tts-server/requirements.txt
python tts-server/edge_tts_server.py
```

It listens on `http://localhost:12004` by default. Set `EDGE_TTS_PORT` to change the port. Then open
**Settings → Voice studio → Voice server URL** and enter `http://localhost:12004`. On a phone, use the
computer's LAN IP instead of localhost.

Endpoints:

- `GET /health`
- `GET /voices`
- `POST /generate` with `{ "text": "...", "voice": "en-US-AriaNeural" }` → MP3 bytes

The Edge engine needs internet. If the service is unreachable, SkyPrep automatically falls back to
the built-in offline voice.

## Optional StyleTTS2 clone proxy

This small proxy connects SkyPrep to the self-hosted TTS API in
[BernieTv/ElevenLabs-Clone](https://github.com/BernieTv/ElevenLabs-Clone). It adds CORS and keeps the
clone's API key out of the browser.

## What the clone needs

The clone is a GPU service, not a drop-in browser library. The repository ships the API code and
configs, but not the StyleTTS2 checkpoint or reference WAV files. Before this proxy can return audio,
the clone needs:

- `StyleTTS2/Models/LibriTTS/epoch_2nd_00074.pth`
- `StyleTTS2/Models/LibriTTS/andreas1.wav`
- `StyleTTS2/Models/LibriTTS/woman1.wav`
- the Python requirements and an NVIDIA GPU (CPU generation is possible but very slow)
- AWS S3 credentials if you keep the clone's default `/generate` endpoint, because it uploads the WAV
  to S3 and returns a presigned URL

Run the clone's `StyleTTS2` API on port `8000` with `API_KEY=12345` (or your own key).

## Run the proxy

From the SkyPrep repository root:

```bash
cp tts-server/.env.example tts-server/.env
# edit tts-server/.env if the clone runs on another machine
cd tts-server
npm start
```

The proxy listens on `http://localhost:12003`.

## Connect SkyPrep

1. Open **Settings → Voice studio**.
2. Choose **Studio clone · self-hosted StyleTTS2**. SkyPrep already selects it by default.
3. Set **Clone server URL** to `http://localhost:12003`.
   On a phone, use the computer's LAN address, for example `http://192.168.1.20:12003`.
4. Leave **Server API key** blank unless you changed the proxy to require one. The proxy adds the
   clone's `API_KEY` from `tts-server/.env`; the browser never sees it.
5. Set **Voice** to `woman` or `andreas`, or press **Load clone voices**.
6. Press **Test voice**, then open any question bank or session and choose the studio engine in the
   audio run-through.

On Android, SkyPrep allows cleartext traffic so the APK can reach a clone on the same Wi-Fi network.
Use the computer's LAN IP, not `localhost`.

If the clone is not running, choose **Device voices** in the same settings card. Device voices work
offline and need no server.

## Endpoints

- `GET /health` → forwards the clone health check
- `GET /voices` → forwards the clone voice list
- `POST /generate` → forwards `{ "text": "...", "target_voice": "woman" }` and replaces the returned
  `audio_url` with a short-lived `/audio/<id>` link
- `GET /audio/<id>` → streams the generated WAV through the proxy, so the browser does not need S3
  CORS access

The proxy accepts the same JSON response as the clone (`audio_url`) and also passes through a direct
audio response if the clone is changed to return WAV bytes.
