let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  return ctx;
}

function tone(audio: AudioContext, freq: number, start: number, duration: number, gainValue = 0.06): void {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, audio.currentTime + start);
  gain.gain.linearRampToValueAtTime(gainValue, audio.currentTime + start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + start + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(audio.currentTime + start);
  osc.stop(audio.currentTime + start + duration + 0.02);
}

export function playFeedback(kind: 'correct' | 'wrong' | 'finish'): void {
  const audio = getCtx();
  if (!audio) return;
  if (audio.state === 'suspended') void audio.resume();
  if (kind === 'correct') {
    tone(audio, 660, 0, 0.12);
    tone(audio, 880, 0.09, 0.16);
  } else if (kind === 'wrong') {
    tone(audio, 220, 0, 0.18, 0.05);
    tone(audio, 180, 0.12, 0.22, 0.04);
  } else {
    [523, 659, 784, 1047].forEach((f, i) => tone(audio, f, i * 0.1, 0.25, 0.05));
  }
}
