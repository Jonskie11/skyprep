let audioContext = null;
let ringTimer = 0;
let ringKind = '';
const liveOscillators = new Set();

export function unlockChatSound() {
  try {
    if (!audioContext) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioContext = new Ctx();
    }
    if (audioContext.state === 'suspended') void audioContext.resume();
  } catch {
    // Audio is optional; the chat should keep working without it.
  }
}

function tone(frequency, start, duration, volume = 0.045) {
  if (!audioContext) return;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0, audioContext.currentTime + start);
  gain.gain.linearRampToValueAtTime(volume, audioContext.currentTime + start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + start + duration);
  oscillator.connect(gain).connect(audioContext.destination);
  liveOscillators.add(oscillator);
  oscillator.onended = () => liveOscillators.delete(oscillator);
  oscillator.start(audioContext.currentTime + start);
  oscillator.stop(audioContext.currentTime + start + duration + 0.02);
}

export function playChatChime() {
  if (!audioContext) unlockChatSound();
  if (!audioContext) return;
  if (audioContext.state === 'suspended') void audioContext.resume();
  if (audioContext.state !== 'running') return;
  tone(880, 0, 0.12);
  tone(1174.66, 0.1, 0.18);
}

export function playTypingTone() {
  if (!audioContext) unlockChatSound();
  if (!audioContext) return;
  const play = () => {
    tone(720, 0, 0.05, 0.018);
    tone(880, 0.07, 0.06, 0.016);
    tone(1040, 0.15, 0.07, 0.014);
  };
  if (audioContext.state === 'suspended') {
    void audioContext.resume().then(() => { if (audioContext?.state === 'running') play(); });
    return;
  }
  if (audioContext.state === 'running') play();
}

export function playReactionPop() {
  if (!audioContext) unlockChatSound();
  if (!audioContext) return;
  const play = () => {
    tone(660, 0, 0.07, 0.035);
    tone(990, 0.055, 0.1, 0.03);
    tone(1320, 0.12, 0.08, 0.02);
  };
  if (audioContext.state === 'suspended') {
    void audioContext.resume().then(() => { if (audioContext?.state === 'running') play(); });
    return;
  }
  if (audioContext.state === 'running') play();
}

function playRingPattern() {
  if (!audioContext || audioContext.state !== 'running') return;
  if (ringKind === 'outgoing') {
    tone(440, 0, 0.35, 0.03);
    tone(480, 0, 0.35, 0.025);
    return;
  }
  tone(880, 0, 0.22, 0.05);
  tone(1046.5, 0.24, 0.22, 0.05);
  tone(880, 0.48, 0.22, 0.05);
}

export function startRingtone(kind = 'incoming') {
  if (!audioContext) unlockChatSound();
  if (!audioContext) return;
  if (audioContext.state === 'suspended') void audioContext.resume();
  if (ringTimer && ringKind === kind) return;
  stopRingtone();
  ringKind = kind;
  playRingPattern();
  ringTimer = window.setInterval(playRingPattern, kind === 'outgoing' ? 1800 : 1500);
}

export function stopRingtone() {
  if (ringTimer) window.clearInterval(ringTimer);
  ringTimer = 0;
  ringKind = '';
  for (const oscillator of liveOscillators) {
    try {
      oscillator.stop();
    } catch {
      // The oscillator may already have ended.
    }
  }
  liveOscillators.clear();
}
