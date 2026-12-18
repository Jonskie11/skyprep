let audioContext: AudioContext | null = null;
let unlockPromise: Promise<void> | null = null;

/**
 * Browsers and Android WebViews only allow delayed speech playback after a
 * real tap. Call this directly from the Listen button so the generated audio
 * can start even after the TTS request finishes.
 */
export function unlockAudioPlayback(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (unlockPromise) return unlockPromise;
  unlockPromise = (async () => {
    try {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        audioContext = audioContext || new AudioCtor();
        if (audioContext.state === 'suspended') await audioContext.resume();
        const buffer = audioContext.createBuffer(1, 1, 22_050);
        const source = audioContext.createBufferSource();
        source.buffer = buffer;
        source.connect(audioContext.destination);
        source.start(0);
      }
    } catch {
      // The per-utterance play button below is the fallback.
    }
    try {
      const silent = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=');
      silent.volume = 0.01;
      await silent.play();
      silent.pause();
    } catch {
      // Autoplay may still be blocked; the reader offers a tap-to-play button.
    }
  })().finally(() => {
    unlockPromise = null;
  });
  return unlockPromise;
}
