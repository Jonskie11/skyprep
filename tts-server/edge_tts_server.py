"""Small self-hosted Edge neural voice server for SkyPrep.

Run:
    pip install edge-tts
    python tts-server/edge_tts_server.py

Then put http://localhost:12004 in Settings -> Voice studio -> Voice server URL.
The server uses Microsoft's free Edge speech service and needs internet.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

try:
    import edge_tts
except ModuleNotFoundError:
    raise SystemExit(
        "The Edge voice needs the Python edge-tts package. "
        "Run: python3 -m pip install -r tts-server/requirements.txt"
    ) from None

PORT = int(os.environ.get("EDGE_TTS_PORT", "12004"))
HOST = os.environ.get("EDGE_TTS_HOST", "0.0.0.0")
VOICE_PATTERN = re.compile(r"^[A-Za-z]{2,3}-[A-Za-z0-9-]+Neural$")

VOICES = [
    {"id": "en-US-AriaNeural", "name": "Aria · warm American female"},
    {"id": "en-US-AvaNeural", "name": "Ava · natural American female"},
    {"id": "en-US-EmmaNeural", "name": "Emma · clear American female"},
    {"id": "en-US-JennyNeural", "name": "Jenny · friendly American female"},
    {"id": "en-US-ChristopherNeural", "name": "Christopher · calm American male"},
    {"id": "en-US-GuyNeural", "name": "Guy · warm American male"},
    {"id": "en-GB-SoniaNeural", "name": "Sonia · British female"},
    {"id": "en-GB-RyanNeural", "name": "Ryan · British male"},
    {"id": "en-AU-NatashaNeural", "name": "Natasha · Australian female"},
    {"id": "en-AU-WilliamNeural", "name": "William · Australian male"},
    {"id": "en-CA-ClaraNeural", "name": "Clara · Canadian female"},
    {"id": "en-IN-NeerjaNeural", "name": "Neerja · Indian female"},
    {"id": "en-PH-RosaNeural", "name": "Rosa · Filipino female"},
    {"id": "en-PH-JamesNeural", "name": "James · Filipino male"},
]


async def synthesize(text: str, voice: str) -> bytes:
    communicate = edge_tts.Communicate(text, voice)
    chunks: list[bytes] = []
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            chunks.append(chunk["data"])
    return b"".join(chunks)


class Handler(BaseHTTPRequestHandler):
    server_version = "SkyPrepEdgeTTS/1.0"

    def log_message(self, fmt: str, *args: object) -> None:
        print(f"[edge-tts] {fmt % args}")

    def cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")

    def json_response(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        path = self.path.split("?", 1)[0]
        if path in ("/", "/health"):
            self.json_response(200, {"ok": True, "service": "skyprep-edge-tts"})
            return
        if path == "/voices":
            self.json_response(200, {"voices": VOICES})
            return
        self.json_response(404, {"detail": "Not found."})

    def do_POST(self) -> None:  # noqa: N802
        if self.path.split("?", 1)[0] != "/generate":
            self.json_response(404, {"detail": "Not found."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 1_000_000:
                self.json_response(413, {"detail": "Send a small JSON body."})
                return
            payload = json.loads(self.rfile.read(length))
            text = str(payload.get("text", "")).strip()
            voice = str(payload.get("voice") or "en-US-AriaNeural").strip()
            if not text:
                self.json_response(400, {"detail": "Text is required."})
                return
            if len(text) > 8000:
                self.json_response(400, {"detail": "Keep text under 8000 characters."})
                return
            if not VOICE_PATTERN.match(voice):
                self.json_response(400, {"detail": "That voice name is not valid."})
                return
            audio = asyncio.run(synthesize(text, voice))
            if not audio:
                self.json_response(502, {"detail": "Microsoft returned no audio."})
                return
            self.send_response(200)
            self.cors()
            self.send_header("Content-Type", "audio/mpeg")
            self.send_header("Content-Length", str(len(audio)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(audio)
        except Exception as exc:  # noqa: BLE001 - report the real failure to the app
            self.json_response(502, {"detail": f"Edge voice failed: {exc}"})


if __name__ == "__main__":
    print(f"SkyPrep Edge voice server on http://{HOST}:{PORT}")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
