import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Check, ExternalLink, Loader2, Play, Sparkles, Trash2, Wand2, Youtube } from 'lucide-react';
import { useApp } from '../store/store';
import { useToast, SectionHead } from '../components/ui';
import {
  extractQuestionsFromTranscript,
  extractQuizFromVideoWithAi,
  generateQuestionsWithAi,
  isAiConfigured,
  transcribeYouTubeWithAi,
  youtubeVideoId,
  type AiConfig,
} from '../lib/ai';
import { boardContextForSubject } from '../lib/boardBlueprint';
import { wordCount } from '../lib/text';
import { uid } from '../lib/utils';
import type { Difficulty, Question, SourceDoc } from '../types';

const COUNTS = [10, 20, 30];
const LETTERS = ['A', 'B', 'C', 'D'];
const VIDEO_DRAFT_KEY = 'skyprep:video-review-draft';

type VideoDraft = {
  url: string;
  transcript: string;
  status: 'idle' | 'running' | 'done' | 'error';
  startedAt: number;
};

function readVideoDraft(): VideoDraft | null {
  try {
    const raw = localStorage.getItem(VIDEO_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as VideoDraft) : null;
  } catch {
    return null;
  }
}

function saveVideoDraft(draft: VideoDraft) {
  try {
    localStorage.setItem(VIDEO_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Storage can be unavailable in private browsing; transcription still works.
  }
}

export function VideoReview() {
  const { state, dispatch } = useApp();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialDraft = useMemo(() => readVideoDraft(), []);
  const active = state.subjects.filter((subject) => subject.active);
  const requestedSubject = searchParams.get('subject') ?? '';
  const requestedUrl = searchParams.get('url') ?? '';
  const [url, setUrl] = useState(requestedUrl || initialDraft?.url || '');
  const [subjectId, setSubjectId] = useState(
    active.some((subject) => subject.id === requestedSubject) ? requestedSubject : active[0]?.id ?? ''
  );
  const [count, setCount] = useState(20);
  const [countInput, setCountInput] = useState('20');
  const [difficulty, setDifficulty] = useState<Difficulty | 'mixed'>('mixed');
  const [questionMode, setQuestionMode] = useState<'copy' | 'create'>('copy');
  const [transcript, setTranscript] = useState(
    initialDraft && initialDraft.url === (requestedUrl || initialDraft.url) ? initialDraft.transcript : ''
  );
  const [busy, setBusy] = useState<'transcribe' | 'generate' | null>(null);
  const [step, setStep] = useState(
    initialDraft?.transcript && initialDraft.status === 'done'
      ? `Transcript restored · ${wordCount(initialDraft.transcript).toLocaleString()} words.`
      : ''
  );
  const [error, setError] = useState('');
  const [draftQuestions, setDraftQuestions] = useState<Question[]>([]);
  const [draftSource, setDraftSource] = useState<{
    sourceId: string;
    subjectId: string;
    title: string;
    transcript: string;
    createdAt: string;
  } | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const [elapsed, setElapsed] = useState(() =>
    initialDraft?.startedAt ? Math.max(0, Math.floor((Date.now() - initialDraft.startedAt) / 1000)) : 0
  );
  const startedAtRef = useRef<number | null>(
    initialDraft?.status === 'running' ? initialDraft.startedAt : null
  );
  const resumedRef = useRef(false);
  const hydratedRef = useRef(false);
  const hiddenDuringTranscribeRef = useRef(false);
  const retryCountRef = useRef(0);
  const videoId = youtubeVideoId(url);
  const subject = active.find((item) => item.id === subjectId);
  const config: AiConfig = useMemo(
    () => ({
      provider: state.settings.aiProvider,
      apiKey: state.settings.aiApiKey,
      model: state.settings.aiModel,
      baseUrl: state.settings.aiBaseUrl,
    }),
    [state.settings.aiProvider, state.settings.aiApiKey, state.settings.aiModel, state.settings.aiBaseUrl]
  );
  const aiReady = isAiConfigured(config);
  const canTranscribe = aiReady && (config.provider === 'gemini' || config.provider === 'skyprep');

  useEffect(() => {
    if (!startedAtRef.current) {
      setElapsed(0);
      return;
    }
    const started = startedAtRef.current;
    setElapsed(Math.floor((Date.now() - started) / 1000));
    if (busy !== 'transcribe') return;
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      return;
    }
    saveVideoDraft({
      url,
      transcript,
      status: busy === 'transcribe' ? 'running' : error ? 'error' : transcript ? 'done' : 'idle',
      startedAt: startedAtRef.current ?? 0,
    });
  }, [url, transcript, busy, error]);

  const transcribe = async (resume = false) => {
    if (!videoId) {
      setError('Paste a valid YouTube link first.');
      return;
    }
    if (!aiReady) {
      setError('Connect SkyPrep AI or Gemini in Settings, or paste a transcript below and generate from it.');
      return;
    }
    if (!resume || !startedAtRef.current) {
      startedAtRef.current = Date.now();
      retryCountRef.current = 0;
    }
    setBusy('transcribe');
    setError('');
    setStep('SkyPrep AI is reading the video and writing a study transcript…');
    try {
      const text = await transcribeYouTubeWithAi({ config, url });
      setTranscript(text);
      setStep(`Transcript ready · ${wordCount(text).toLocaleString()} words. Review it, then generate questions.`);
      startedAtRef.current = null;
      retryCountRef.current = 0;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The video could not be transcribed.');
      setStep('');
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && busy === 'transcribe') {
        hiddenDuringTranscribeRef.current = true;
        return;
      }
      if (
        document.visibilityState === 'visible' &&
        hiddenDuringTranscribeRef.current &&
        !busy &&
        startedAtRef.current &&
        !transcript &&
        aiReady &&
        videoId
      ) {
        hiddenDuringTranscribeRef.current = false;
        void transcribe(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pageshow', onVisibilityChange);
    window.addEventListener('focus', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', onVisibilityChange);
      window.removeEventListener('focus', onVisibilityChange);
    };
  }, [aiReady, busy, transcript, videoId, url, config]);

  useEffect(() => {
    if (busy || !hiddenDuringTranscribeRef.current || !startedAtRef.current || transcript || !aiReady || !videoId) return;
    hiddenDuringTranscribeRef.current = false;
    void transcribe(true);
  }, [aiReady, busy, transcript, videoId, url, config]);

  useEffect(() => {
    if (busy || !error || !startedAtRef.current || transcript || !aiReady || !videoId) return;
    if (!/failed to send|failed to fetch|network|abort|interrupted|load failed|timed out|timeout/i.test(error)) return;
    if (retryCountRef.current >= 2) return;
    retryCountRef.current += 1;
    const timer = window.setTimeout(() => void transcribe(true), 600);
    return () => window.clearTimeout(timer);
  }, [aiReady, busy, error, transcript, videoId, url, config]);

  useEffect(() => {
    if (resumedRef.current || !initialDraft || !initialDraft.startedAt) return;
    if (initialDraft.status !== 'running' && initialDraft.status !== 'error') return;
    if (initialDraft.url !== url || Date.now() - initialDraft.startedAt > 10 * 60 * 1000) return;
    resumedRef.current = true;
    if (aiReady && videoId) {
      void transcribe(true);
    } else {
      setError('Transcription was interrupted. Tap Transcribe video to resume.');
    }
  }, [aiReady, initialDraft, url, videoId]);

  const generate = async () => {
    if (!subject) {
      setError('Choose a subject first.');
      return;
    }
    if (wordCount(transcript) < 40) {
      setError('Add a longer transcript first — at least a few paragraphs.');
      return;
    }
    if (!aiReady) {
      setError('Connect an AI provider in Settings first.');
      return;
    }
    setBusy('generate');
    setError('');
    setStep(
      questionMode === 'copy'
        ? `Copying up to ${count} questions from the video transcript…`
        : `Writing ${count} fresh board-style questions from the video transcript…`
    );
    try {
      let generated =
        questionMode === 'copy' ? extractQuestionsFromTranscript(transcript, count) : [];
      if (questionMode === 'copy' && generated.length < Math.min(count, 3)) {
        setStep('The captions do not include the choices. Reading the quiz from the video…');
        try {
          generated = await extractQuizFromVideoWithAi({
            config,
            url,
            subject: subject.name,
            maxQuestions: count,
          });
        } catch {
          generated = [];
        }
      }
      if (!generated.length) {
        setStep(
          questionMode === 'copy'
            ? `Could not read the choices from the video. Writing ${count} questions from the transcript…`
            : `Writing ${count} fresh board-style questions from the video transcript…`
        );
        try {
          generated = await generateQuestionsWithAi({
            config,
            text: transcript,
            title: `YouTube review · ${videoId || 'video'}`,
            subject: subject.name,
            maxQuestions: count,
            difficulty,
            boardContext: boardContextForSubject(subject.name),
            extractQuestions: questionMode === 'copy',
          });
        } catch (err) {
          if (questionMode !== 'copy') throw err;
          setStep(`No copyable quiz found. Writing ${count} fresh questions from the transcript…`);
          generated = await generateQuestionsWithAi({
            config,
            text: transcript,
            title: `YouTube review · ${videoId || 'video'}`,
            subject: subject.name,
            maxQuestions: count,
            difficulty,
            boardContext: boardContextForSubject(subject.name),
            extractQuestions: false,
          });
        }
      }
      if (!generated.length) throw new Error('The AI did not return usable questions from this transcript.');
      const now = new Date().toISOString();
      const sourceId = `src_video_${videoId || uid('video')}`;
      const questions: Question[] = generated.map((question) => ({
        id: uid('q'),
        subjectId: subject.id,
        sourceId,
        author: 'AI',
        topic: 'Video review',
        type: question.type,
        stem: question.stem,
        choices: question.choices,
        answer: question.answer,
        explanation: question.explanation,
        excerpt: question.excerpt,
        difficulty: question.difficulty,
        tags: [...new Set([...question.tags, 'youtube', 'video-review', questionMode === 'copy' ? 'copied-from-video' : 'ai-generated'])],
        createdAt: now,
        origin: 'generated',
      }));
      setDraftQuestions(questions);
      setDraftSource({
        sourceId,
        subjectId: subject.id,
        title: `YouTube review · ${videoId || 'video'}`,
        transcript,
        createdAt: now,
      });
      setStep(`Review ${questions.length} questions below. Nothing has been added to the bank yet.`);
      window.setTimeout(() => previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The AI could not generate questions from this video.');
      setStep('');
    } finally {
      setBusy(null);
    }
  };

  const removeDraftQuestion = (id: string) => {
    const next = draftQuestions.filter((question) => question.id !== id);
    setDraftQuestions(next);
    if (!next.length) {
      setDraftSource(null);
      setStep('All questions removed. Nothing was added to the bank.');
    }
  };

  const discardDraft = () => {
    const total = draftQuestions.length;
    setDraftQuestions([]);
    setDraftSource(null);
    setStep(`Discarded ${total} unsaved question${total === 1 ? '' : 's'}. Nothing was added to the bank.`);
  };

  const saveDraft = () => {
    if (!draftSource || !draftQuestions.length) return;
    const draftSubject = state.subjects.find((item) => item.id === draftSource.subjectId);
    const existing = state.sources.find((source) => source.id === draftSource.sourceId);
    if (existing) {
      dispatch({
        type: 'source/update',
        id: draftSource.sourceId,
        patch: {
          text: draftSource.transcript,
          generatedCount: existing.generatedCount + draftQuestions.length,
          wordCount: wordCount(draftSource.transcript),
        },
      });
      dispatch({ type: 'questions/add', questions: draftQuestions });
    } else {
      const source: SourceDoc = {
        id: draftSource.sourceId,
        subjectId: draftSource.subjectId,
        title: draftSource.title,
        author: 'YouTube',
        kind: 'notes',
        fileName: url,
        text: draftSource.transcript,
        wordCount: wordCount(draftSource.transcript),
        createdAt: draftSource.createdAt,
        generatedCount: draftQuestions.length,
      };
      dispatch({ type: 'source/add', source, questions: draftQuestions });
    }
    const subjectName = draftSubject?.name ?? 'this subject';
    toast({
      title: `${draftQuestions.length} questions added`,
      message: `From ${subjectName} video review. You can delete the whole set from Library later.`,
      tone: 'good',
    });
    setStep(`Added ${draftQuestions.length} questions to ${subjectName}.`);
    setDraftQuestions([]);
    setDraftSource(null);
    navigate('/bank');
  };

  return (
    <div className="page">
      <div className="page-head">
        <div className="titles">
          <div className="eyebrow">Video review lab</div>
          <h1 className="page-title">Turn a YouTube review into a question set</h1>
          <p className="page-sub">
            Paste a lecture, review, or discussion video. SkyPrep AI watches it, writes a study transcript, and
            turns that transcript into board-style questions with explanations.
          </p>
        </div>
        <div className="page-actions">
          <Link to="/videos" className="btn btn-ghost">
            <Youtube /> Video library
          </Link>
          <Link to="/study" className="btn btn-ghost">
            <ArrowLeft /> Study room
          </Link>
        </div>
      </div>

      <div className="grid setup-grid" style={{ alignItems: 'start' }}>
        <div className="stack stack-4">
          <div className="card card-pad stack stack-4">
            <SectionHead title="Video" action={<Youtube size={18} />} />
            <div className="field">
              <label className="label" htmlFor="video-url">YouTube link</label>
              <input
                id="video-url"
                className="input"
                placeholder="https://www.youtube.com/watch?v=..."
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setError('');
                }}
              />
              <span className="help">Works with regular videos, Shorts, and live replays that have spoken audio.</span>
            </div>

            {videoId && (
              <div className="video-embed">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${videoId}`}
                  title="YouTube video review"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              </div>
            )}

            <div className="row row-wrap gap-8">
              <button type="button" className="btn btn-primary" onClick={() => void transcribe()} disabled={!videoId || busy !== null || !canTranscribe}>
                {busy === 'transcribe' ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
                {busy === 'transcribe' ? `Transcribing… ${elapsed}s` : 'Transcribe video'}
              </button>
              {videoId && (
                <a className="btn btn-ghost" href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noreferrer">
                  <ExternalLink size={15} /> Open on YouTube
                </a>
              )}
            </div>
            {!canTranscribe && (
              <div className="banner warn">
                <AlertTriangle size={16} />
                <span>
                  Video transcription needs SkyPrep AI or Gemini. Connect it in <Link to="/settings" style={{ fontWeight: 700, textDecoration: 'underline' }}>Settings</Link>,
                  or paste a transcript below.
                </span>
              </div>
            )}
            {step && <div className="banner"><Sparkles size={16} /><span>{step}</span></div>}
            {error && <div className="banner warn"><AlertTriangle size={16} /><span>{error}</span></div>}
          </div>

          <div className="card card-pad stack stack-3">
            <SectionHead title="Transcript" action={<span className="badge">{wordCount(transcript)} words</span>} />
            <span className="help">
              AI fills this in. You can also paste a transcript or your own notes if the video has no captions or
              the AI cannot access it.
            </span>
            <textarea
              className="input video-transcript"
              placeholder="Paste the video transcript or your notes here…"
              value={transcript}
              onChange={(event) => setTranscript(event.target.value)}
            />
          </div>
        </div>

        <div className="stack stack-4 setup-summary">
          <div className="card card-pad card-sky stack stack-4">
            <div className="row between">
              <div className="eyebrow">Question set</div>
              <Wand2 size={18} style={{ color: 'var(--accent-ink)' }} />
            </div>
            <div className="field">
              <label className="label" htmlFor="video-subject">Subject</label>
              <select id="video-subject" className="select" value={subjectId} onChange={(event) => setSubjectId(event.target.value)}>
                {active.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label">How many questions?</label>
              <div className="row row-wrap gap-8" style={{ alignItems: 'center' }}>
                {COUNTS.map((value) => (
                  <button
                    type="button"
                    key={value}
                    className={`chip ${count === value ? 'active' : ''}`}
                    onClick={() => {
                      setCount(value);
                      setCountInput(String(value));
                    }}
                  >
                    {value}
                  </button>
                ))}
                <label className="tiny muted" htmlFor="video-count">Custom</label>
                <input
                  id="video-count"
                  className="input"
                  type="number"
                  min={1}
                  max={100}
                  inputMode="numeric"
                  style={{ width: 92 }}
                  value={countInput}
                  onChange={(event) => {
                    const raw = event.target.value;
                    setCountInput(raw);
                    const next = Number(raw);
                    if (raw.trim() && Number.isFinite(next) && next > 0) {
                      setCount(Math.min(100, Math.round(next)));
                    }
                  }}
                  onBlur={() => {
                    const next = Number(countInput);
                    const normalized = Number.isFinite(next) && next > 0 ? Math.min(100, Math.round(next)) : count;
                    setCount(normalized);
                    setCountInput(String(normalized));
                  }}
                />
              </div>
            </div>
            <div className="field">
              <label className="label">Question source</label>
              <div className="row row-wrap gap-8">
                <button type="button" className={`chip ${questionMode === 'copy' ? 'active' : ''}`} onClick={() => setQuestionMode('copy')}>
                  Copy from video
                </button>
                <button type="button" className={`chip ${questionMode === 'create' ? 'active' : ''}`} onClick={() => setQuestionMode('create')}>
                  Create new
                </button>
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="video-difficulty">Difficulty</label>
              <select id="video-difficulty" className="select" value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty | 'mixed')}>
                <option value="mixed">Mixed (recommended)</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
            <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => void generate()} disabled={busy !== null || !subject || !aiReady}>
              {busy === 'generate' ? <Loader2 /> : <Play />}
              {busy === 'generate' ? 'Writing questions…' : `Generate ${count} questions`}
            </button>
            <span className="tiny muted">You will review every question before anything is saved to the bank.</span>
          </div>

          <div className="card card-pad">
            <div className="card-title mb-2">How it works</div>
            <ul className="stack stack-2 small muted" style={{ lineHeight: 1.55 }}>
              <li>Paste a public YouTube review or discussion.</li>
              <li>Gemini watches the video and writes a detailed transcript.</li>
              <li>SkyPrep turns the transcript into MCQs and true/false items.</li>
              <li>Every item includes an explanation and the transcript source.</li>
              <li>Use the bank to edit, print, or add the questions to a mock exam.</li>
            </ul>
          </div>
        </div>
      </div>

      {draftQuestions.length > 0 && (
        <div ref={previewRef} className="card card-pad stack stack-4" style={{ marginTop: 20 }}>
          <SectionHead
            title={`Review ${draftQuestions.length} question${draftQuestions.length === 1 ? '' : 's'}`}
            action={<span className="badge">Not saved yet</span>}
          />
          <div className="banner">
            <Sparkles size={16} />
            <span>Nothing is in the bank yet. Remove anything you do not want, then add the rest.</span>
          </div>
          <div className="stack stack-3">
            {draftQuestions.map((question, index) => (
              <div key={question.id} className="card card-pad">
                <div className="row between" style={{ alignItems: 'flex-start', gap: 12 }}>
                  <div className="row row-wrap gap-8" style={{ alignItems: 'center' }}>
                    <span className="badge">Q{index + 1}</span>
                    <span className="tiny muted">{question.difficulty}</span>
                    {question.tags.includes('copied-from-video') && <span className="badge">copied</span>}
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => removeDraftQuestion(question.id)}
                  >
                    <Trash2 size={15} /> Remove
                  </button>
                </div>
                <div style={{ fontWeight: 700, lineHeight: 1.45, margin: '10px 0' }}>{question.stem}</div>
                <div className="stack stack-1">
                  {question.choices.map((choice, choiceIndex) => (
                    <div
                      key={`${question.id}-${choiceIndex}`}
                      className="small"
                      style={{
                        display: 'flex',
                        gap: 8,
                        padding: '5px 9px',
                        borderRadius: 8,
                        background:
                          choiceIndex === question.answer ? 'rgba(56, 189, 248, 0.16)' : 'transparent',
                      }}
                    >
                      <strong>{LETTERS[choiceIndex]}.</strong>
                      <span>{choice}</span>
                    </div>
                  ))}
                </div>
                <div className="small muted" style={{ marginTop: 10, lineHeight: 1.5 }}>
                  <strong style={{ color: 'var(--text)' }}>Answer:</strong> {LETTERS[question.answer]}.{' '}
                  {question.explanation}
                </div>
              </div>
            ))}
          </div>
          <div className="row row-wrap gap-8">
            <button type="button" className="btn btn-primary" onClick={saveDraft}>
              <Check size={16} /> Add {draftQuestions.length} to bank
            </button>
            <button type="button" className="btn btn-danger" onClick={discardDraft}>
              <Trash2 size={16} /> Discard all
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
