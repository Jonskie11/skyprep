import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Headphones, LoaderCircle, Pause, Play, SkipBack, SkipForward, Square, Volume2 } from 'lucide-react';
import type { Question } from '../types';
import { Modal } from './ui';
import {
  BUILTIN_VOICES,
  EDGE_VOICES,
  listTtsVoices,
  loadTtsSettings,
  saveTtsSettings,
  synthesizeSpeech,
  ttsConfigured,
  ttsEngineLabel,
  warmTts,
  type TtsEngine,
  type TtsSettings,
  type TtsVoice,
} from '../lib/tts';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function clean(text: string): string {
  return text.replace(/_____/g, 'blank').replace(/\s+/g, ' ').trim();
}

type NarrationPart = { text: string; pause: number; label?: string };

function narrationParts(question: Question, index: number, reveal: boolean): NarrationPart[] {
  const parts: NarrationPart[] = [
    { text: `Question ${index + 1}.`, pause: 220, label: 'Q' },
    { text: clean(question.stem), pause: 560 },
  ];
  question.choices.forEach((choice, i) => {
    parts.push({ text: `${LETTERS[i]}. ${clean(choice)}`, pause: 260, label: LETTERS[i] });
  });
  if (reveal) {
    parts.push({ text: `Answer. ${LETTERS[question.answer]}. ${clean(question.choices[question.answer] || '')}`, pause: 520, label: 'Ans' });
    if (question.explanation) {
      parts.push({ text: clean(question.explanation), pause: 340, label: 'Why' });
    }
  }
  return parts;
}

function voiceScore(voice: SpeechSynthesisVoice): number {
  let score = 0;
  if (voice.lang === 'en-US') score += 10;
  else if (voice.lang.toLowerCase().startsWith('en')) score += 5;
  if (/natural|neural|premium|enhanced|studio/i.test(voice.name)) score += 30;
  if (/samantha|ava|serena|karen|moira|tessa|zoe|allison|susan|jenny|aria|sonia|libby|michelle|joanna|matthew/i.test(voice.name)) score += 14;
  if (/google/i.test(voice.name)) score += 8;
  if (voice.localService) score += 2;
  return score;
}

function voiceLabel(voice: SpeechSynthesisVoice): string {
  const quality = /natural|neural|premium|enhanced|studio/i.test(voice.name) ? ' · natural' : '';
  return `${voice.name}${quality} (${voice.lang})`;
}

export function AudioRunthrough({
  questions,
  startIndex = 0,
  revealAnswers = true,
  title = 'Listen to the run-through',
  onClose,
}: {
  questions: Question[];
  startIndex?: number;
  revealAnswers?: boolean;
  title?: string;
  onClose: () => void;
}) {
  const deviceSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  const initialTts = useMemo(() => loadTtsSettings(), []);
  const [tts, setTts] = useState<TtsSettings>(initialTts);
  const [engine, setEngine] = useState<TtsEngine>(
    initialTts.engine !== 'device' && ttsConfigured(initialTts) ? initialTts.engine : 'device'
  );
  const [index, setIndex] = useState(Math.min(Math.max(0, startIndex), Math.max(0, questions.length - 1)));
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [preparingLabel, setPreparingLabel] = useState('');
  const [audioError, setAudioError] = useState('');
  const [audioNotice, setAudioNotice] = useState('');
  const [needsTap, setNeedsTap] = useState(false);
  const [reveal, setReveal] = useState(revealAnswers);
  const [rate, setRate] = useState(0.92);
  const [voiceName, setVoiceName] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [studioVoices, setStudioVoices] = useState<TtsVoice[]>([]);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef('');
  const abortRef = useRef<AbortController | null>(null);
  const prefetchRef = useRef<AbortController | null>(null);
  const prefetchIndexRef = useRef<number | null>(null);
  const indexRef = useRef(index);
  const revealRef = useRef(reveal);
  const rateRef = useRef(rate);
  const voiceRef = useRef(voiceName);
  const runIdRef = useRef(0);
  const pausedRef = useRef(false);

  indexRef.current = index;
  revealRef.current = reveal;
  rateRef.current = rate;
  voiceRef.current = voiceName;
  pausedRef.current = paused;

  const studioReady = engine !== 'device' && ttsConfigured({ ...tts, engine });
  const canPlay = engine === 'device' ? deviceSupported : studioReady;
  const current = questions[index];
  const studioVoiceValue =
    engine === 'edge' ? tts.edgeVoice : engine === 'builtin' ? tts.builtinVoice : tts.cloneVoice;
  const studioVoiceName = studioVoices.find((voice) => voice.id === studioVoiceValue)?.name || studioVoiceValue;

  const clearAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = '';
    }
  }, []);

  useEffect(() => {
    const reload = () => {
      const next = loadTtsSettings();
      setTts(next);
      if (next.engine === 'device') {
        setEngine('device');
      } else if (ttsConfigured(next)) {
        setEngine(next.engine);
      }
    };
    window.addEventListener('skyprep:tts', reload);
    return () => window.removeEventListener('skyprep:tts', reload);
  }, []);

  useEffect(() => {
    if (!deviceSupported) return undefined;
    const load = () => {
      const list = window.speechSynthesis.getVoices()
        .filter((voice) => voice.lang.toLowerCase().startsWith('en'))
        .sort((a, b) => voiceScore(b) - voiceScore(a));
      setVoices(list);
      setVoiceName((current) => current || list[0]?.name || '');
    };
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load);
  }, [deviceSupported]);

  useEffect(() => {
    if (engine === 'device' || !studioReady) return undefined;
    if (engine === 'edge') {
      setStudioVoices(EDGE_VOICES);
      return undefined;
    }
    if (engine === 'builtin') {
      setStudioVoices(BUILTIN_VOICES);
      return undefined;
    }
    let cancelled = false;
    void listTtsVoices({ ...tts, engine })
      .then((list) => {
        if (!cancelled) setStudioVoices(list);
      })
      .catch(() => {
        if (!cancelled) setStudioVoices([]);
      });
    return () => {
      cancelled = true;
    };
  }, [engine, studioReady, tts.engine, tts.cloneUrl, tts.cloneApiKey, tts.cloneVoice, tts.builtinVoice]);

  const cancelSynthesis = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const stop = useCallback(() => {
    runIdRef.current += 1;
    cancelSynthesis();
    prefetchRef.current?.abort();
    prefetchRef.current = null;
    prefetchIndexRef.current = null;
    if (deviceSupported) window.speechSynthesis.cancel();
    utteranceRef.current = null;
    clearAudio();
    setPlaying(false);
    setPaused(false);
    setPreparing(false);
    setPreparingLabel('');
    setNeedsTap(false);
    pausedRef.current = false;
  }, [cancelSynthesis, clearAudio, deviceSupported]);

  const speak = useCallback((nextIndex: number) => {
    if (!deviceSupported || !questions.length) return;
    runIdRef.current += 1;
    cancelSynthesis();
    const runId = runIdRef.current;
    clearAudio();
    window.speechSynthesis.cancel();
    const safeIndex = Math.min(Math.max(0, nextIndex), questions.length - 1);
    const question = questions[safeIndex];
    if (!question) return;
    const parts = narrationParts(question, safeIndex, revealRef.current);
    let partIndex = 0;
    const selected = window.speechSynthesis.getVoices().find((voice) => voice.name === voiceRef.current);

    const finishQuestion = () => {
      if (runIdRef.current !== runId) return;
      if (safeIndex < questions.length - 1) {
        const next = safeIndex + 1;
        setIndex(next);
        indexRef.current = next;
        window.setTimeout(() => {
          if (runIdRef.current === runId && !pausedRef.current) speak(next);
        }, 720);
      } else {
        setPlaying(false);
        setPaused(false);
      }
    };

    const speakPart = () => {
      if (runIdRef.current !== runId) return;
      const part = parts[partIndex];
      if (!part) {
        finishQuestion();
        return;
      }
      partIndex += 1;
      const utterance = new SpeechSynthesisUtterance(part.text);
      utterance.rate = rateRef.current;
      utterance.pitch = 1.0;
      if (selected) utterance.voice = selected;
      utterance.onend = () => {
        if (runIdRef.current !== runId) return;
        window.setTimeout(speakPart, part.pause);
      };
      utterance.onerror = () => {
        if (runIdRef.current !== runId) return;
        setPlaying(false);
        setPaused(false);
      };
      utteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    };

    setIndex(safeIndex);
    indexRef.current = safeIndex;
    setPlaying(true);
    setPaused(false);
    setPreparing(false);
    setAudioError('');
    setNeedsTap(false);
    pausedRef.current = false;
    speakPart();
  }, [cancelSynthesis, clearAudio, deviceSupported, questions]);

  const prefetchQuestion = useCallback((nextIndex: number, voiceEngine: TtsEngine) => {
    if (voiceEngine === 'device' || nextIndex < 0 || nextIndex >= questions.length) return;
    if (prefetchIndexRef.current === nextIndex) return;
    prefetchRef.current?.abort();
    const controller = new AbortController();
    prefetchRef.current = controller;
    prefetchIndexRef.current = nextIndex;
    const question = questions[nextIndex];
    if (!question) return;
    const script = narrationParts(question, nextIndex, revealRef.current).map((part) => part.text).join('\n\n');
    void synthesizeSpeech(script, { ...tts, engine: voiceEngine }, undefined, controller.signal).catch(() => {
      // A prefetch is best-effort; the real playback request will try again.
    });
  }, [questions, tts]);

  const playStudio = useCallback(async (nextIndex: number, voiceEngine: TtsEngine = engine) => {
    if (!questions.length) return;
    const runId = ++runIdRef.current;
    cancelSynthesis();
    const controller = new AbortController();
    abortRef.current = controller;
    if (deviceSupported) window.speechSynthesis.cancel();
    clearAudio();
    const safeIndex = Math.min(Math.max(0, nextIndex), questions.length - 1);
    const question = questions[safeIndex];
    if (!question) return;
    if (prefetchIndexRef.current !== null && prefetchIndexRef.current !== safeIndex) {
      prefetchRef.current?.abort();
      prefetchRef.current = null;
      prefetchIndexRef.current = null;
    }
    const parts = narrationParts(question, safeIndex, revealRef.current);
    const script = parts.map((part) => part.text).join('\n\n');

    setIndex(safeIndex);
    indexRef.current = safeIndex;
    setPlaying(true);
    setPaused(false);
    setPreparing(true);
    setPreparingLabel(voiceEngine === 'builtin' ? 'Preparing the built-in voice…' : 'Preparing studio audio…');
    setAudioError('');
    setNeedsTap(false);
    pausedRef.current = false;

    let fallbackTriggered = false;
    const startedAt = Date.now();
    const maybeFallback = () => {
      if (fallbackTriggered || Date.now() - startedAt < 12_000) return;
      if (abortRef.current !== controller || voiceEngine !== 'builtin' || !deviceSupported) return;
      fallbackTriggered = true;
      controller.abort();
      setEngine('device');
      setAudioNotice('The built-in voice is taking too long on this device, so your device voice is reading instead. You can switch back in Settings.');
      speak(safeIndex);
    };
    const fallbackTimer = window.setTimeout(maybeFallback, 12_000);

    try {
      const blob = await synthesizeSpeech(
        script,
        { ...tts, engine: voiceEngine },
        (message) => {
          maybeFallback();
          if (!pausedRef.current) setPreparingLabel(message);
        },
        controller.signal
      );
      if (runIdRef.current !== runId || controller.signal.aborted) return;
      abortRef.current = null;
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audio.playbackRate = rateRef.current;
      audio.onended = () => {
        if (runIdRef.current !== runId) return;
        audioRef.current = null;
        if (audioUrlRef.current) {
          URL.revokeObjectURL(audioUrlRef.current);
          audioUrlRef.current = '';
        }
        if (safeIndex < questions.length - 1) {
          const next = safeIndex + 1;
          setIndex(next);
          indexRef.current = next;
          window.setTimeout(() => {
            if (runIdRef.current === runId && !pausedRef.current) void playStudio(next, voiceEngine);
          }, 620);
        } else {
          setPlaying(false);
          setPaused(false);
        }
      };
      audio.onerror = () => {
        if (runIdRef.current !== runId) return;
        setPlaying(false);
        setPaused(false);
        setAudioError('The studio audio could not be played on this device.');
      };
      audioRef.current = audio;
      setPreparing(false);
      setPreparingLabel('');
      if (pausedRef.current) {
        setPlaying(false);
        setPaused(true);
        return;
      }
      setPlaying(true);
      setPaused(false);
      try {
        await audio.play();
      } catch (playError) {
        if ((playError as { name?: string })?.name === 'NotAllowedError') {
          setPlaying(false);
          setPaused(false);
          setNeedsTap(true);
          setAudioError('Your browser paused the voice. Tap Play to start it.');
          return;
        }
        throw playError;
      }
      prefetchQuestion(safeIndex + 1, voiceEngine);
    } catch (err) {
      if (runIdRef.current !== runId || fallbackTriggered) return;
      setPreparing(false);
      setPreparingLabel('');
      if (controller.signal.aborted) {
        setPlaying(false);
        setPaused(false);
        return;
      }
      if (voiceEngine === 'clone') {
        setEngine('builtin');
        setAudioNotice('The studio clone could not be reached, so the built-in voice is reading this question instead.');
        void playStudio(safeIndex, 'builtin');
        return;
      }
      if (deviceSupported) {
        setEngine('device');
        setAudioNotice('The neural voice could not finish on this device, so your device voice is reading instead. You can switch back in Settings.');
        speak(safeIndex);
        return;
      }
      setPlaying(false);
      setPaused(false);
      setAudioError(err instanceof Error ? err.message : 'The studio voice could not be generated.');
    } finally {
      window.clearTimeout(fallbackTimer);
    }
  }, [cancelSynthesis, clearAudio, deviceSupported, engine, prefetchQuestion, questions, speak, tts]);

  useEffect(() => {
    if (!canPlay) return undefined;
    void warmTts({ ...tts, engine });
    prefetchQuestion(index + 1, engine);
    const timer = window.setTimeout(() => {
      if (engine === 'device') speak(index);
      else void playStudio(index);
    }, 350);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
      abortRef.current = null;
      prefetchRef.current?.abort();
      prefetchRef.current = null;
      if (deviceSupported) window.speechSynthesis.cancel();
      clearAudio();
    };
    // Start once when the panel opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resumeBlockedAudio = () => {
    const audio = audioRef.current;
    if (!audio) {
      setNeedsTap(false);
      void playStudio(index);
      return;
    }
    setNeedsTap(false);
    setAudioError('');
    void audio.play().then(() => {
      setPlaying(true);
      setPaused(false);
      pausedRef.current = false;
    }).catch(() => {
      setNeedsTap(true);
      setAudioError('Tap Play once more to allow sound.');
    });
  };

  const togglePlay = () => {
    if (preparing) {
      if (paused) {
        setPaused(false);
        pausedRef.current = false;
        setPreparingLabel('Preparing audio…');
      } else {
        setPaused(true);
        pausedRef.current = true;
        setPreparingLabel('Paused — finishing this question’s audio.');
      }
      return;
    }
    if (engine !== 'device') {
      if (needsTap && audioRef.current) {
        resumeBlockedAudio();
        return;
      }
      if (!studioReady) {
        setAudioError('Add a studio voice in Settings first, or switch to Device voices.');
        return;
      }
      if (paused && audioRef.current) {
        void audioRef.current.play();
        setPaused(false);
        setPlaying(true);
        pausedRef.current = false;
        return;
      }
      if (playing && audioRef.current) {
        audioRef.current.pause();
        setPaused(true);
        pausedRef.current = true;
        return;
      }
      void playStudio(index);
      return;
    }
    if (!deviceSupported) return;
    if (paused) {
      if (utteranceRef.current) {
        window.speechSynthesis.resume();
        setPaused(false);
        setPlaying(true);
        pausedRef.current = false;
      } else {
        speak(index);
      }
      return;
    }
    if (playing) {
      window.speechSynthesis.pause();
      setPaused(true);
      pausedRef.current = true;
      return;
    }
    speak(index);
  };

  const jump = (delta: number) => {
    const next = Math.min(Math.max(0, index + delta), questions.length - 1);
    if (engine === 'device') speak(next);
    else void playStudio(next);
  };

  const changeRate = (value: number) => {
    setRate(value);
    rateRef.current = value;
    if (audioRef.current) audioRef.current.playbackRate = value;
  };

  const changeReveal = (value: boolean) => {
    setReveal(value);
    revealRef.current = value;
    if (engine !== 'device' && (playing || preparing)) {
      stop();
      window.setTimeout(() => void playStudio(index), 80);
    }
  };

  const changeEngine = (next: TtsEngine) => {
    if (next === engine) return;
    stop();
    setEngine(next);
    setAudioError('');
    setAudioNotice('');
    setStudioVoices([]);
  };

  const changeStudioVoice = (id: string) => {
    const next =
      engine === 'edge'
        ? { ...tts, edgeVoice: id }
        : engine === 'builtin'
          ? { ...tts, builtinVoice: id }
          : { ...tts, cloneVoice: id };
    setTts(next);
    saveTtsSettings(next);
    if (playing || paused) stop();
  };

  const goToVoiceSettings = () => {
    stop();
    onClose();
    window.location.hash = '#/settings';
  };

  const close = () => {
    stop();
    onClose();
  };

  const previewParts = useMemo(() => {
    if (!current) return [];
    return narrationParts(current, index, reveal);
  }, [current, index, reveal]);

  return (
    <Modal
      open
      onClose={close}
      title={title}
      subtitle={`${questions.length} question${questions.length === 1 ? '' : 's'} · ${ttsEngineLabel(engine)}`}
      wide
      footer={
        <>
          <span className="tiny muted" style={{ marginRight: 'auto' }}>
            <Volume2 size={13} /> {engine === 'device'
              ? 'Sound plays through this device. Question text does not leave it.'
              : engine === 'builtin'
                ? 'Audio is generated on this device. Question text never leaves it.'
                : engine === 'edge'
                  ? 'Question text is sent to Microsoft’s Edge voice service to generate audio.'
                  : 'Question text is sent to your studio clone server to generate audio.'}
          </span>
          <button type="button" className="btn btn-primary" onClick={close}>Done</button>
        </>
      }
    >
      {!canPlay ? (
        <div className="audio-unsupported">
          <Headphones size={28} />
          <h3>{engine === 'device' ? 'Audio is not available in this browser' : 'Studio voice is not set up'}</h3>
          <p>
            {engine === 'device'
              ? 'Try Chrome, Edge, or Safari on this device. You can also set up a studio voice in Settings.'
              : 'Add the clone server URL in Settings, then come back to the audio run-through.'}
          </p>
          <div className="row gap-8" style={{ justifyContent: 'center', marginTop: 14, flexWrap: 'wrap' }}>
            {engine !== 'device' && deviceSupported && (
              <button type="button" className="btn btn-soft" onClick={() => setEngine('device')}>Use device voice</button>
            )}
            <button type="button" className="btn btn-primary" onClick={goToVoiceSettings}>Open voice settings</button>
          </div>
        </div>
      ) : (
        <div className="audio-runthrough">
          <div className="audio-now">
            <div className="audio-now-icon"><Headphones size={26} /></div>
            <div className="audio-now-copy">
              <span className="eyebrow">Now reading · {index + 1} of {questions.length}</span>
              <strong>{current?.stem}</strong>
              <div className="audio-script" aria-live="polite">
                {previewParts.map((part, i) => (
                  <span key={`${i}-${part.text.slice(0, 12)}`} className="audio-script-line">
                    <span className="audio-script-tag">{part.label || ''}</span>
                    <span>{part.text}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {audioNotice && (
            <div className="banner" style={{ alignItems: 'flex-start' }}>
              <span className="flex-1">{audioNotice}</span>
            </div>
          )}

          {audioError && (
            <div className="banner warn" style={{ alignItems: 'flex-start' }}>
              <span className="flex-1">{audioError}</span>
              {needsTap && (
                <button type="button" className="btn btn-primary btn-sm" onClick={resumeBlockedAudio}>Play</button>
              )}
              {deviceSupported && engine !== 'device' && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEngine('device')}>Use device voice</button>
              )}
            </div>
          )}

          <div className="audio-controls">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => jump(-1)} disabled={index === 0} aria-label="Previous question">
              <SkipBack size={16} />
            </button>
            <button type="button" className="btn btn-primary audio-play" onClick={togglePlay}>
              {preparing && !paused ? <LoaderCircle size={18} className="spin" /> : paused ? <Play size={18} /> : playing ? <Pause size={18} /> : <Play size={18} />}
              {preparing ? (paused ? 'Resume' : 'Pause') : paused ? 'Resume' : playing ? 'Pause' : 'Play'}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => jump(1)} disabled={index >= questions.length - 1} aria-label="Next question">
              <SkipForward size={16} />
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={stop} aria-label="Stop audio">
              <Square size={15} /> Stop
            </button>
          </div>

          {preparing && preparingLabel && <div className="tiny muted" aria-live="polite">{preparingLabel}</div>}

          <div className="audio-options">
            <label className="field audio-speed">
              <span className="label">Speed <strong>{rate.toFixed(2)}×</strong></span>
              <input
                type="range"
                min="0.6"
                max="1.4"
                step="0.02"
                value={rate}
                onChange={(event) => changeRate(Number(event.target.value))}
                aria-label="Speech speed"
              />
              <span className="audio-speed-hint"><small>Slower</small><small>Natural</small><small>Faster</small></span>
            </label>
            <label className="field">
              <span className="label">Voice engine</span>
              <select className="select" value={engine} onChange={(event) => changeEngine(event.target.value as TtsEngine)}>
                <option value="edge">Edge neural voice · online</option>
                <option value="builtin">Built-in studio voice · offline</option>
                <option value="device" disabled={!deviceSupported}>Device voices · offline</option>
                <option value="clone">Studio clone · self-hosted</option>
              </select>
            </label>
            {engine === 'device' ? (
              <label className="field">
                <span className="label">Voice</span>
                <select className="select" value={voiceName} onChange={(event) => setVoiceName(event.target.value)}>
                  {voices.length === 0 && <option value="">Device voice</option>}
                  {voices.map((voice) => <option key={voice.name} value={voice.name}>{voiceLabel(voice)}</option>)}
                </select>
              </label>
            ) : (
              <label className="field">
                <span className="label">{engine === 'edge' ? 'Edge voice' : engine === 'builtin' ? 'Built-in voice' : 'Studio voice'}</span>
                {studioVoices.length ? (
                  <select className="select" value={studioVoiceValue} onChange={(event) => changeStudioVoice(event.target.value)}>
                    {studioVoices.map((voice) => <option key={voice.id} value={voice.id}>{voice.name}</option>)}
                  </select>
                ) : (
                  <input
                    className="input"
                    value={studioVoiceValue}
                    onChange={(event) => changeStudioVoice(event.target.value)}
                    placeholder="Clone voice name"
                    spellCheck={false}
                  />
                )}
                <span className="help">{studioVoiceName} · change voices in Settings</span>
              </label>
            )}
            <p className="audio-voice-tip">
              {engine === 'device'
                ? <>For the most human sound, choose a voice marked <strong>natural</strong>, <strong>enhanced</strong>, or <strong>premium</strong>. Those voices are installed on her device and read the question, choices, answer, and explanation as separate blocks.</>
                : engine === 'edge'
                  ? <>The <strong>Edge neural voice</strong> is free and very natural. It needs internet; if it is unavailable, SkyPrep falls back to the built-in voice. Later plays reuse the session cache.</>
                  : engine === 'builtin'
                    ? <>The <strong>built-in studio voice</strong> runs entirely on this device. The first question loads the voice model; later questions reuse it and the session cache. Nothing is uploaded.</>
                    : <>Studio voices are generated by the <strong>studio clone</strong>. The first play prepares each question; later plays reuse the session cache. Question text is sent to your clone server only when studio voice is selected.</>}
            </p>
            <label className="audio-toggle">
              <input type="checkbox" checked={reveal} onChange={(event) => changeReveal(event.target.checked)} />
              <span>Read answer + explanation</span>
            </label>
          </div>

          <div className="audio-track">
            {questions.map((question, i) => (
              <button
                type="button"
                key={question.id}
                className={`audio-track-dot ${i === index ? 'active' : ''}`}
                onClick={() => { if (engine === 'device') speak(i); else void playStudio(i); }}
                title={`Question ${i + 1}`}
                aria-label={`Play question ${i + 1}`}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}
