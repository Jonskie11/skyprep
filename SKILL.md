# Skill: local-neural-tts

## When to use
Use this skill when you need to generate high-quality, human-like voiceovers, text-to-speech, or simulated voice synthesis locally using open-source or free neural tools without consuming paid API credits (like ElevenLabs).

## How to use
Run local Python scripts utilizing `edge-tts` or `kokoro` for zero-cost, natural-sounding audio synthesis.

### Quick Setup
```bash
pip install edge-tts
```

### Python Script Example (`local_voice.py`)
```python
import asyncio
import edge_tts

async def generate_voice(text: str, output_path: str = "voice_output.mp3", voice: str = "en-US-AriaNeural"):
    """
    Generates a free, high-quality, human-like neural voiceover using edge-tts.
    Available English voices include:
    - en-US-AriaNeural (Warm, professional female)
    - en-US-ChristopherNeural (Clear, professional male)
    - en-GB-SoniaNeural (British female)
    - en-AU-NatashaNeural (Australian female)
    """
    communicate = edge_tts.Communicate(text, voice)
    await communicate.save(output_path)
    print(f"Neural voice saved to {output_path}")

if __name__ == "__main__":
    sample_text = "Welcome! This is a completely free, locally generated neural voiceover that sounds remarkably human."
    asyncio.run(generate_voice(sample_text))
```
