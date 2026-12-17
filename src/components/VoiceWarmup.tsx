import { useEffect } from 'react';
import { preloadBuiltinVoice } from '../lib/kokoro';
import { loadTtsSettings } from '../lib/tts';

type Connection = { saveData?: boolean; effectiveType?: string };

function shouldPreload(): boolean {
  if (loadTtsSettings().engine !== 'builtin') return false;
  const connection = (navigator as Navigator & { connection?: Connection }).connection;
  if (connection?.saveData) return false;
  return !connection?.effectiveType || !/(^|-)2g$/.test(connection.effectiveType);
}

export function VoiceWarmup() {
  useEffect(() => {
    let active = true;
    const start = () => {
      if (!active || !shouldPreload()) return;
      const settings = loadTtsSettings();
      void preloadBuiltinVoice(undefined, [settings.builtinVoice]).catch(() => {});
    };
    const timer = window.setTimeout(start, 800);
    const onSettings = (event: Event) => {
      const next = (event as CustomEvent<{ engine?: string }>).detail;
      if (next?.engine === 'builtin') start();
    };
    window.addEventListener('online', start);
    window.addEventListener('skyprep:tts', onSettings);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener('online', start);
      window.removeEventListener('skyprep:tts', onSettings);
    };
  }, []);
  return null;
}
