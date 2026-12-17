# ReachMora Voice - Text-to-Speech & Voiceover

**Part of ReachMora 2D Shorts skill.** Free AI voice generation and voiceover integration.

## Overview

The ReachMora engine provides two ways to add voice to your shorts:
1. **Free TTS** — automatic AI voice generation from your script
2. **Custom Voiceover** — upload your own recording

## Quick Start

### Free TTS (automatic)
```bash
python -m engine auto "Your Topic" --length 30
```
Uses the default "alloy" voice. No setup required.

### Custom Voiceover
```bash
python -m engine auto "Your Topic" --length 30 --voice my-recording.mp3
```
Your recording replaces the AI voice entirely.

## Voice Options

### Free TTS Voices
The engine uses FreeLLMAPI for text-to-speech. Default voice: **alloy**

Change the voice with:
```bash
python -m engine auto "Your Topic" --length 30 --tts-voice nova
```

Available voices (via FreeLLMAPI):
- `alloy` (default) — balanced, clear
- `nova` — slightly brighter
- `echo` — deeper tone
- `fable` — warm, expressive
- `onyx` — authoritative

### Custom Voiceover Files
Supported formats: `.mp3`, `.wav`, `.m4a`

Multiple parts:
```bash
python -m engine join <project> part1.mp3 part2.mp3
```

## How It Works

### Free TTS Pipeline
1. Script sentences are sent to FreeLLMAPI
2. Each sentence generates audio separately
3. Audio parts are concatenated with ffmpeg
4. Result: `<project>/voice.wav`

### Custom Voiceover Pipeline
1. Your file is copied to `<project>/voice.<ext>`
2. Engine aligns it with the script
3. Word-level timing is generated

### Timing & Alignment
After voice generation, the engine runs ASR alignment:
- **85%+ matched** = good alignment (normal)
- **70-84%** = acceptable
- **Below 70%** = recording differs from script, consider re-recording

The timing file (`timing.json`) maps each word to its timestamp for caption sync.

## Voice Quality Tips

### For Custom Recordings
- Use a quiet room
- Speak clearly at consistent pace
- Record each sentence separately for best alignment
- Match the script text exactly

### For Free TTS
- Works out of the box
- Sentences are generated independently, so long sentences may have slight pauses
- Each sentence is a separate audio chunk, concatenated seamlessly

## Troubleshooting

### "rate limit... waiting"
Free tier's per-minute limit. Wait and retry.

### Low alignment score
- Custom recording: ensure audio matches script.txt exactly
- Free TTS: check if script.txt was modified after generation

### No sound in final video
- Check `voice.wav` exists in project folder
- Verify `timing.json` has valid timestamps
- Run `python -m engine doctor` to check setup

## Engine Commands

```bash
# Generate video with free TTS
python -m engine auto "Topic" --length 45

# Generate with custom voice
python -m engine auto "Topic" --length 45 --voice recording.mp3

# Change TTS voice
python -m engine auto "Topic" --length 45 --tts-voice nova

# Join multiple voice parts
python -m engine join <project> a.mp3 b.mp3

# Re-align after voice change
python -m engine align <project>
```

## Integration with Video

Voice timing drives:
- **Captions** — word-by-word subtitle sync
- **Shot timing** — each shot aligns to specific words
- **SFX triggers** — sound effects placed at word boundaries
- **Music ducking** — music volume drops during speech

## Examples

### Quick free voice video
```bash
cd <skill-folder>
python -m engine auto "The Unforgiving Friend" --length 30
# Output: ~/ReachMora-Shorts/the-unforgiving-friend/out/*.mp4
```

### Custom voiceover video
```bash
cd <skill-folder>
python -m engine auto "My Story" --length 45 --voice my-narration.mp3
```

### Multi-part voiceover
```bash
cd <skill-folder>
python -m engine join my-project intro.mp3 main.mp3 outro.mp3
python -m engine align my-project
python -m engine render my-project
```

---

*ReachMora Voice. Part of ReachMora 2D Shorts. Made by ReachMora.*