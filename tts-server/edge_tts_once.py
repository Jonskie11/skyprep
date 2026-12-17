"""Synthesize one MP3 from JSON on stdin. Audio bytes go to stdout.

Used by the Vite voice middleware and by the desktop build. Keeping this
process separate means the app never needs a long-running Python service.
"""

import asyncio
import json
import sys

try:
    import edge_tts
except ModuleNotFoundError:
    print(
        "The Edge voice needs the Python edge-tts package. "
        "Run: python3 -m pip install -r tts-server/requirements.txt",
        file=sys.stderr,
    )
    raise SystemExit(1)


async def synthesize(text: str, voice: str) -> None:
    communicate = edge_tts.Communicate(text, voice)
    out = sys.stdout.buffer
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            out.write(chunk["data"])
            out.flush()


def main() -> int:
    try:
        payload = json.load(sys.stdin)
        text = str(payload.get("text", "")).strip()
        voice = str(payload.get("voice") or "en-US-AriaNeural").strip()
        if not text:
            print("No text was provided.", file=sys.stderr)
            return 2
        if len(text) > 8000:
            print("Text is too long. Keep each request under 8000 characters.", file=sys.stderr)
            return 2
        asyncio.run(synthesize(text, voice))
        return 0
    except Exception as exc:  # noqa: BLE001 - the caller needs the real reason
        print(str(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
