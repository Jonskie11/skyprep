import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Flag,
  Headphones,
  Home,
  Layers,
  Play,
  RotateCcw,
  Timer,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../store/store';
import { useSession } from '../store/session';
import { currentAccountId } from '../lib/skychat';
import type { Attempt, AttemptItem, Question, StudySession } from '../types';
import { attemptScore } from '../lib/selection';
import { formatTime, pct, plural, uid } from '../lib/utils';
import { playFeedback } from '../lib/sound';
import { loadTtsSettings, ttsConfigured, warmTts } from '../lib/tts';
import { unlockAudioPlayback } from '../lib/audioUnlock';
import { SourceViewer } from '../components/SourceViewer';
import { ReviewList } from '../components/ReviewList';
import { AudioRunthrough } from '../components/AudioRunthrough';
import { Confetti, DifficultyBadge, EmptyState, Modal, Progress, Ring, SubjectGlyph, SubjectIcon, TypeBadge, useToast } from '../components/ui';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const PROGRESS_KEY = 'skyprep.sessionProgress.v1';

function progressKey(): string {
  return `${PROGRESS_KEY}.${currentAccountId()}`;
}

interface AnswerEntry {
  choice: number | null;
  flagged: boolean;
  timeSpent: number;
}

type AnswerMap = Record<string, AnswerEntry>;

function readProgress(sessionId: string): { index: number; answers: AnswerMap } | null {
  try {
    const raw = sessionStorage.getItem(progressKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { sessionId: string; index: number; answers: AnswerMap };
    if (parsed.sessionId !== sessionId) return null;
    return { index: parsed.index ?? 0, answers: parsed.answers ?? {} };
  } catch {
    return null;
  }
}

function writeProgress(sessionId: string, index: number, answers: AnswerMap): void {
  try {
    sessionStorage.setItem(progressKey(), JSON.stringify({ sessionId, index, answers }));
  } catch {
    // ignore storage limits
  }
}

function Stem({ text }: { text: string }) {
  if (!text.includes('_____')) return <>{text}</>;
  const parts = text.split('_____');
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {part}
          {i < parts.length - 1 && <span className="blank">blank</span>}
        </Fragment>
      ))}
    </>
  );
}

export function SessionPage() {
  const { state, dispatch } = useApp();
  const { session, startSession, clearSession } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const [finishedAttempt, setFinishedAttempt] = useState<Attempt | null>(null);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [index, setIndex] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [restored, setRestored] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [sourceFor, setSourceFor] = useState<{ sourceId: string; questionId: string } | null>(null);
  const questionStart = useRef(Date.now());
  const finishedRef = useRef(false);
  const restoredRef = useRef(false);
  const answersRef = useRef<AnswerMap>({});

  const questions = useMemo(() => {
    if (!session) return [];
    return session.questionIds
      .map((id) => state.questions.find((q) => q.id === id))
      .filter((q): q is Question => Boolean(q));
  }, [session, state.questions]);

  useEffect(() => {
    if (!questions.length) return;
    const settings = loadTtsSettings();
    if (ttsConfigured(settings)) void warmTts(settings);
  }, [questions.length]);

  const isExam = session?.mode === 'exam';
  const isFlashcard = session?.mode === 'flashcard';
  const current = questions[index];
  const currentAnswer = current ? answers[current.id] : undefined;
  const answeredCount = questions.filter((q) => answers[q.id]?.choice != null).length;

  useEffect(() => {
    if (!session || restoredRef.current || !questions.length) return;
    restoredRef.current = true;
    const saved = readProgress(session.id);
    if (saved) {
      answersRef.current = saved.answers;
      setAnswers(saved.answers);
      setIndex(Math.min(saved.index, Math.max(0, questions.length - 1)));
    }
    setRestored(true);
  }, [session, questions.length]);

  useEffect(() => {
    if (!session || !restored || finishedAttempt) return;
    writeProgress(session.id, index, answers);
  }, [session, index, answers, restored, finishedAttempt]);

  const deadline = session?.limitSec ? new Date(session.startedAt).getTime() + session.limitSec * 1000 : null;
  const remaining = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;

  useEffect(() => {
    if (!deadline || !restored || finishedAttempt) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [deadline, restored, finishedAttempt]);

  const submit = useCallback(
    (auto = false, override?: AnswerMap) => {
      if (!session || finishedRef.current) return;
      finishedRef.current = true;
      const saved = readProgress(session.id);
      const sourceAnswers = { ...(saved?.answers ?? {}), ...answersRef.current, ...(override ?? {}) };
      const finishedAt = new Date();
      const items: AttemptItem[] = questions.map((q) => {
        const a = sourceAnswers[q.id];
        const choice = a?.choice ?? null;
        return {
          questionId: q.id,
          choice,
          correct: choice != null && choice === q.answer,
          flagged: Boolean(a?.flagged),
          timeSpent: Math.max(0, Math.round(a?.timeSpent ?? 0)),
        };
      });
      const score = items.filter((i) => i.correct).length;
      const durationSec = Math.max(
        1,
        Math.round((finishedAt.getTime() - new Date(session.startedAt).getTime()) / 1000)
      );
      const attempt: Attempt = {
        id: uid('attempt'),
        mode: session.mode,
        subjectIds: session.subjectIds,
        label: session.label,
        startedAt: session.startedAt,
        finishedAt: finishedAt.toISOString(),
        limitSec: session.limitSec ?? undefined,
        durationSec,
        items,
        score,
        total: items.length,
      };
      dispatch({ type: 'attempt/record', attempt });
      if (state.settings.sound) playFeedback('finish');
      setFinishedAttempt(attempt);
      setConfirmSubmit(false);
      clearSession();
      if (auto) toast({ title: 'Time’s up', message: 'Your exam was submitted automatically.', tone: 'bad' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [session, questions, dispatch, state.settings.sound, clearSession, toast]
  );

  const submitRef = useRef(submit);
  submitRef.current = submit;

  useEffect(() => {
    if (restored && remaining === 0 && !finishedRef.current) submitRef.current(true);
  }, [restored, remaining]);

  const choose = useCallback(
    (choice: number) => {
      if (!current || !session) return;
      const prev = answersRef.current;
      const already = prev[current.id]?.choice;
      if (!isExam && already != null) return;
      const elapsed = Math.round((Date.now() - questionStart.current) / 1000);
      questionStart.current = Date.now();
      const next = {
        ...prev,
        [current.id]: {
          choice,
          flagged: prev[current.id]?.flagged ?? false,
          timeSpent: (prev[current.id]?.timeSpent ?? 0) + Math.max(0, elapsed),
        },
      };
      answersRef.current = next;
      setAnswers(next);
      writeProgress(session.id, index, next);
      if (state.settings.sound) playFeedback(choice === current.answer ? 'correct' : 'wrong');
    },
    [current, index, isExam, session, state.settings.sound]
  );

  const toggleFlag = useCallback(() => {
    if (!current || !session) return;
    const prev = answersRef.current;
    const next = {
      ...prev,
      [current.id]: {
        choice: prev[current.id]?.choice ?? null,
        flagged: !(prev[current.id]?.flagged ?? false),
        timeSpent: prev[current.id]?.timeSpent ?? 0,
      },
    };
    answersRef.current = next;
    setAnswers(next);
    writeProgress(session.id, index, next);
  }, [current, index, session]);

  const goNext = useCallback(() => {
    if (index < questions.length - 1) {
      setIndex(index + 1);
      questionStart.current = Date.now();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (!isExam) {
      submit();
    } else {
      setConfirmSubmit(true);
    }
  }, [index, questions.length, isExam, submit]);

  const goPrev = useCallback(() => {
    if (index > 0) {
      setIndex(index - 1);
      questionStart.current = Date.now();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isFlashcard || finishedAttempt || sourceFor || confirmSubmit || confirmExit) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const key = e.key.toLowerCase();
      if (!current) return;
      if (['1', '2', '3', '4', '5', '6'].includes(key)) {
        e.preventDefault();
        choose(Number(key) - 1);
      } else if (['a', 'b', 'c', 'd'].includes(key)) {
        e.preventDefault();
        choose(key.charCodeAt(0) - 97);
      } else if (key === 'enter') {
        if (!isExam && currentAnswer?.choice != null) {
          e.preventDefault();
          goNext();
        }
      } else if (key === 'arrowright') {
        e.preventDefault();
        goNext();
      } else if (key === 'arrowleft') {
        e.preventDefault();
        goPrev();
      } else if (key === 'f') {
        e.preventDefault();
        toggleFlag();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choose, current, currentAnswer, finishedAttempt, goNext, goPrev, isExam, isFlashcard, sourceFor, confirmSubmit, confirmExit, toggleFlag]);

  if (finishedAttempt) {
    return (
      <Results
        attempt={finishedAttempt}
        onRetryMissed={(ids) => {
          const missed = finishedAttempt.items.filter((i) => !i.correct).map((i) => i.questionId);
          const retryIds = ids ?? missed;
          if (!retryIds.length) return;
          startSession({
            id: uid('sess'),
            mode: 'review',
            label: 'Retry missed items',
            questionIds: retryIds,
            subjectIds: finishedAttempt.subjectIds,
            limitSec: null,
            startedAt: new Date().toISOString(),
          });
          finishedRef.current = false;
          setFinishedAttempt(null);
          answersRef.current = {};
          setAnswers({});
          setIndex(0);
          questionStart.current = Date.now();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onDone={() => navigate('/study')}
      />
    );
  }

  if (!session || !questions.length) {
    return (
      <div className="page">
        <div className="card card-pad">
          <EmptyState
            title="No active session"
            text="Choose practice or a timed exam to begin. Your last session may have been completed."
            action={
              <>
                <Link to="/practice" className="btn btn-primary">
                  <Play /> Practice
                </Link>
                <Link to="/study" className="btn btn-ghost">
                  Study room
                </Link>
              </>
            }
          />
        </div>
      </div>
    );
  }

  if (isFlashcard) {
    return (
      <FlashcardSession
        session={session}
        questions={questions}
        onFinish={(answerMap) => submit(false, answerMap)}
        onExit={() => {
          clearSession();
          navigate('/study');
        }}
      />
    );
  }

  const subject = state.subjects.find((s) => s.id === current?.subjectId);
  const source = state.sources.find((s) => s.id === current?.sourceId);
  const answered = currentAnswer?.choice != null;
  const progressPct = pct(index + (answered ? 1 : 0), questions.length);
  const flaggedCount = questions.filter((q) => answers[q.id]?.flagged).length;
  const timerWarn = remaining !== null && remaining <= 60;

  return (
    <div className="session-shell">
      <div className="session-top">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmExit(true)}>
          <ArrowLeft /> Exit
        </button>
        <div className="session-progress">
          <span className="session-count">
            {index + 1} / {questions.length}
          </span>
          <Progress value={progressPct} size="sm" />
        </div>
        <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { void unlockAudioPlayback(); setAudioOpen(true); }}>
            <Headphones size={15} /> Listen
          </button>
          {isExam && remaining !== null ? (
            <span className={`timer ${timerWarn ? 'warn' : ''}`} aria-live="off">
              <Clock size={15} /> {formatTime(remaining)}
            </span>
          ) : (
            <span className="badge">{isExam ? 'Exam' : 'Practice'}</span>
          )}
        </div>
      </div>

      <div className={isExam ? 'exam-layout' : ''}>
        <div className="stack stack-3">
          <div className="card question-card">
            <div className="q-meta">
              {subject && (
                <span className="badge" style={{ background: `color-mix(in srgb, ${subject.color} 18%, var(--surface-solid))`, color: 'var(--ink-soft)' }}>
                  <SubjectGlyph icon={subject.icon} size={12} /> {subject.name}
                </span>
              )}
              <TypeBadge type={current.type} />
              <DifficultyBadge difficulty={current.difficulty} />
              {source && (
                <span className="tiny muted truncate" style={{ maxWidth: 220 }}>
                  {source.title}
                </span>
              )}
              <button
                type="button"
                className="icon-btn"
                style={{ marginLeft: 'auto' }}
                onClick={() => dispatch({ type: 'bookmark/toggle', id: current.id })}
                aria-label={state.bookmarks.includes(current.id) ? 'Remove bookmark' : 'Bookmark this question'}
                aria-pressed={state.bookmarks.includes(current.id)}
              >
                <Bookmark
                  size={16}
                  fill={state.bookmarks.includes(current.id) ? '#0ea5e9' : 'none'}
                  color={state.bookmarks.includes(current.id) ? '#0ea5e9' : undefined}
                />
              </button>
            </div>

            <h2 className="q-stem">
              <Stem text={current.stem} />
            </h2>

            <div className="choices">
              {current.choices.map((choice, j) => {
                const isChosen = currentAnswer?.choice === j;
                let cls = 'choice';
                if (!isExam && answered) {
                  if (j === current.answer) cls += ' correct';
                  else if (isChosen) cls += ' wrong';
                  else cls += ' dim';
                } else if (isChosen) {
                  cls += ' selected';
                }
                return (
                  <button
                    type="button"
                    key={j}
                    className={cls}
                    onClick={() => choose(j)}
                    disabled={!isExam && answered}
                    aria-pressed={isChosen}
                  >
                    <span className="choice-letter">{LETTERS[j]}</span>
                    <span className="choice-text">{choice}</span>
                    {!isExam && answered && j === current.answer && (
                      <span className="choice-mark">
                        <Check size={17} color="#0f9d76" />
                      </span>
                    )}
                    {!isExam && answered && isChosen && j !== current.answer && (
                      <span className="choice-mark">
                        <X size={17} color="#dc2648" />
                      </span>
                    )}
                    {isExam && isChosen && (
                      <span className="choice-mark">
                        <CheckCircle2 size={17} color="#0ea5e9" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {!isExam && answered && (
              <div className={`explain ${currentAnswer?.choice === current.answer ? 'good' : 'bad'}`}>
                <div className="explain-title">
                  {currentAnswer?.choice === current.answer ? (
                    <>
                      <CheckCircle2 size={15} /> Correct
                    </>
                  ) : (
                    <>
                      <XCircle size={15} /> Not quite — the answer is {LETTERS[current.answer]}
                    </>
                  )}
                </div>
                <div className="explain-body">{current.explanation}</div>
                {current.excerpt && (
                  <blockquote className="source-quote">“{current.excerpt}”</blockquote>
                )}
                {current.sourceId && (
                  <button
                    type="button"
                    className="source-link"
                    onClick={() => setSourceFor({ sourceId: current.sourceId!, questionId: current.id })}
                  >
                    <BookOpen size={13} /> View source{current.page ? ` · page ${current.page}` : ''}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="session-foot">
            <div className="row gap-8">
              {isExam && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={goPrev} disabled={index === 0}>
                  <ArrowLeft /> Previous
                </button>
              )}
              <span className="kbd-hint">
                <span className="kbd">1</span>–<span className="kbd">4</span> to answer
                {!isExam && (
                  <>
                    <span className="dot-sep" />
                    <span className="kbd">Enter</span> next
                  </>
                )}
              </span>
            </div>
            <div className="row gap-8">
              {isExam ? (
                <>
                  <button type="button" className="btn btn-ghost" onClick={toggleFlag}>
                    <Flag size={15} fill={currentAnswer?.flagged ? '#f59e0b' : 'none'} color={currentAnswer?.flagged ? '#b45309' : undefined} />
                    {currentAnswer?.flagged ? 'Flagged' : 'Flag'}
                  </button>
                  {index < questions.length - 1 ? (
                    <button type="button" className="btn btn-primary" onClick={goNext}>
                      Next <ArrowRight />
                    </button>
                  ) : (
                    <button type="button" className="btn btn-primary" onClick={() => setConfirmSubmit(true)}>
                      Submit exam <CheckCircle2 />
                    </button>
                  )}
                </>
              ) : (
                <button type="button" className="btn btn-primary btn-lg" onClick={goNext} disabled={!answered}>
                  {index < questions.length - 1 ? (
                    <>
                      Next question <ArrowRight />
                    </>
                  ) : (
                    <>
                      Finish practice <CheckCircle2 />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {isExam && (
          <aside className="exam-side">
            <div className="card card-pad">
              <div className="row between mb-3">
                <span className="card-title">Navigator</span>
                <span className="badge">{answeredCount}/{questions.length}</span>
              </div>
              <div className="qnav">
                {questions.map((q, i) => {
                  const a = answers[q.id];
                  const cls = [
                    'qnav-dot',
                    a?.choice != null ? 'answered' : '',
                    a?.flagged ? 'flagged' : '',
                    i === index ? 'current' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <button
                      type="button"
                      key={q.id}
                      className={cls}
                      onClick={() => {
                        setIndex(i);
                        questionStart.current = Date.now();
                      }}
                      aria-label={`Question ${i + 1}${a?.choice != null ? ', answered' : ''}${a?.flagged ? ', flagged' : ''}`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
              <div className="meta-line mt-3" style={{ gap: 10 }}>
                <span className="row gap-6">
                  <span className="heat-cell" data-level="1" style={{ width: 9, height: 9 }} /> Answered
                </span>
                <span className="row gap-6">
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#f59e0b' }} /> Flagged
                </span>
              </div>
              <hr className="divider" style={{ margin: '14px 0' }} />
              <div className="stack stack-2 small">
                <div className="row between">
                  <span className="muted">Unanswered</span>
                  <strong>{questions.length - answeredCount}</strong>
                </div>
                <div className="row between">
                  <span className="muted">Flagged</span>
                  <strong>{flaggedCount}</strong>
                </div>
                <div className="row between">
                  <span className="muted">Time left</span>
                  <strong style={{ color: timerWarn ? 'var(--bad)' : undefined }}>
                    {remaining !== null ? formatTime(remaining) : '—'}
                  </strong>
                </div>
              </div>
              <button type="button" className="btn btn-primary btn-block mt-3" onClick={() => setConfirmSubmit(true)}>
                Submit exam
              </button>
            </div>
            <div className="card card-pad">
              <div className="row gap-8 small muted" style={{ alignItems: 'flex-start' }}>
                <Timer size={15} style={{ flex: 'none', marginTop: 2 }} />
                <span>You can change answers until you submit. The exam auto-submits when the timer ends.</span>
              </div>
            </div>
          </aside>
        )}
      </div>

      <Modal
        open={confirmSubmit}
        onClose={() => setConfirmSubmit(false)}
        title="Submit your exam?"
        subtitle="Once submitted, your answers are locked and scored."
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmSubmit(false)}>
              Keep working
            </button>
            <button type="button" className="btn btn-primary" onClick={() => submit()}>
              Submit and see results
            </button>
          </>
        }
      >
        <div className="stack stack-3">
          <div className="grid grid-3" style={{ gap: 10 }}>
            <div className="card card-pad card-flat" style={{ padding: 14 }}>
              <div className="stat-label">Answered</div>
              <div className="stat-value" style={{ fontSize: 24 }}>{answeredCount}</div>
            </div>
            <div className="card card-pad card-flat" style={{ padding: 14 }}>
              <div className="stat-label">Unanswered</div>
              <div className="stat-value" style={{ fontSize: 24 }}>{questions.length - answeredCount}</div>
            </div>
            <div className="card card-pad card-flat" style={{ padding: 14 }}>
              <div className="stat-label">Flagged</div>
              <div className="stat-value" style={{ fontSize: 24 }}>{flaggedCount}</div>
            </div>
          </div>
          {questions.length - answeredCount > 0 && (
            <div className="banner warn">
              <AlertTriangle size={16} /> Unanswered items will be marked incorrect.
            </div>
          )}
        </div>
      </Modal>

      {audioOpen && (
        <AudioRunthrough
          questions={questions}
          startIndex={index}
          revealAnswers={!isExam}
          title="Listen to this session"
          onClose={() => setAudioOpen(false)}
        />
      )}

      <Modal
        open={confirmExit}
        onClose={() => setConfirmExit(false)}
        title="Leave this session?"
        subtitle={isExam ? 'The timer keeps running while you are away.' : 'Your answers so far are saved on this device.'}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmExit(false)}>
              Stay
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                clearSession();
                navigate('/study');
              }}
            >
              Leave session
            </button>
          </>
        }
      >
        <p className="small muted">
          {isExam
            ? 'If you leave, you can come back to this session from the Study page, but the countdown continues from the original start time.'
            : 'You can come back later and continue where you left off.'}
        </p>
      </Modal>

      {sourceFor && (
        <SourceViewer
          sourceId={sourceFor.sourceId}
          questionId={sourceFor.questionId}
          onClose={() => setSourceFor(null)}
        />
      )}
    </div>
  );
}

function FlashcardSession({
  session,
  questions,
  onFinish,
  onExit,
}: {
  session: StudySession;
  questions: Question[];
  onFinish: (answers: AnswerMap) => void;
  onExit: () => void;
}) {
  const { state, dispatch } = useApp();
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [grades, setGrades] = useState<Record<string, boolean>>({});
  const [sourceFor, setSourceFor] = useState<{ sourceId: string; questionId: string } | null>(null);
  const current = questions[index];
  if (!current) return null;

  const subject = state.subjects.find((s) => s.id === current.subjectId);
  const source = state.sources.find((s) => s.id === current.sourceId);
  const known = Object.values(grades).filter(Boolean).length;
  const again = Object.values(grades).filter((value) => !value).length;

  const finish = (next: Record<string, boolean>) => {
    const answerMap: AnswerMap = {};
    for (const question of questions) {
      const correct = next[question.id] === true;
      answerMap[question.id] = {
        choice: correct ? question.answer : (question.answer + 1) % Math.max(1, question.choices.length),
        flagged: false,
        timeSpent: 0,
      };
    }
    onFinish(answerMap);
  };

  const grade = (correct: boolean) => {
    const next = { ...grades, [current.id]: correct };
    if (index >= questions.length - 1) {
      finish(next);
      return;
    }
    setGrades(next);
    setFlipped(false);
    setIndex((value) => value + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const go = (delta: number) => {
    const next = Math.min(questions.length - 1, Math.max(0, index + delta));
    if (next === index) return;
    setIndex(next);
    setFlipped(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="session-shell">
      <div className="session-top">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onExit}>
          <ArrowLeft /> Exit
        </button>
        <div className="session-progress">
          <span className="session-count">
            {index + 1} / {questions.length}
          </span>
          <Progress value={pct(index, questions.length)} size="sm" />
        </div>
        <span className="badge" title={session.label}>
          <Layers size={13} /> Flashcards
        </span>
      </div>

      <div className="flashcard-wrap">
        <div className="flashcard-head">
          <div className="row row-wrap gap-8">
            {subject && (
              <span
                className="badge"
                style={{
                  background: `color-mix(in srgb, ${subject.color} 18%, var(--surface-solid))`,
                  color: 'var(--ink-soft)',
                }}
              >
                <SubjectGlyph icon={subject.icon} size={12} /> {subject.name}
              </span>
            )}
            <TypeBadge type={current.type} />
            <DifficultyBadge difficulty={current.difficulty} />
            {source && (
              <span className="tiny muted truncate" style={{ maxWidth: 240 }}>
                {source.title}
              </span>
            )}
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => dispatch({ type: 'bookmark/toggle', id: current.id })}
            aria-label={state.bookmarks.includes(current.id) ? 'Remove bookmark' : 'Bookmark this question'}
            aria-pressed={state.bookmarks.includes(current.id)}
          >
            <Bookmark
              size={17}
              fill={state.bookmarks.includes(current.id) ? '#0ea5e9' : 'none'}
              color={state.bookmarks.includes(current.id) ? '#0ea5e9' : undefined}
            />
          </button>
        </div>

        <div
          className={`flashcard ${flipped ? 'flipped' : ''}`}
          role="button"
          tabIndex={0}
          aria-label={flipped ? 'Flashcard answer. Click to flip back.' : 'Flashcard question. Click to reveal the answer.'}
          onClick={() => setFlipped((value) => !value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              setFlipped((value) => !value);
            } else if (event.key === 'ArrowRight') {
              event.preventDefault();
              go(1);
            } else if (event.key === 'ArrowLeft') {
              event.preventDefault();
              go(-1);
            }
          }}
        >
          <div className="flashcard-inner">
            <div className="flashcard-face flashcard-front">
              <span className="flashcard-kicker">Question {index + 1} of {questions.length}</span>
              <h2 className="flashcard-stem">
                <Stem text={current.stem} />
              </h2>
              <span className="flashcard-hint">Click or tap to reveal the answer</span>
            </div>
            <div className="flashcard-face flashcard-back">
              <span className="flashcard-kicker">Answer</span>
              <div className="flashcard-answer">
                {LETTERS[current.answer]}. {current.choices[current.answer]}
              </div>
              <p className="flashcard-explanation">{current.explanation}</p>
              {current.excerpt && <blockquote className="source-quote">“{current.excerpt}”</blockquote>}
              {current.sourceId && (
                <button
                  type="button"
                  className="source-link"
                  onClick={(event) => {
                    event.stopPropagation();
                    setSourceFor({ sourceId: current.sourceId!, questionId: current.id });
                  }}
                >
                  <BookOpen size={13} /> View source{current.page ? ` · page ${current.page}` : ''}
                </button>
              )}
              <span className="flashcard-hint">Click or tap to flip back</span>
            </div>
          </div>
        </div>

        <div className="flashcard-actions">
          {!flipped ? (
            <button type="button" className="btn btn-primary btn-lg" onClick={() => setFlipped(true)}>
              Reveal answer
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-ghost btn-lg" onClick={() => grade(false)}>
                <RotateCcw /> Again
              </button>
              <button type="button" className="btn btn-primary btn-lg" onClick={() => grade(true)}>
                <Check /> Got it
              </button>
            </>
          )}
        </div>

        <div className="flashcard-nav">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(-1)} disabled={index === 0}>
            <ArrowLeft /> Previous
          </button>
          <span className="small muted">
            {known} known · {again} again
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => go(1)}
            disabled={index === questions.length - 1}
          >
            Next <ArrowRight />
          </button>
        </div>
      </div>

      {sourceFor && (
        <SourceViewer
          sourceId={sourceFor.sourceId}
          questionId={sourceFor.questionId}
          onClose={() => setSourceFor(null)}
        />
      )}
    </div>
  );
}

function Results({
  attempt,
  onRetryMissed,
  onDone,
}: {
  attempt: Attempt;
  onRetryMissed: (ids?: string[]) => void;
  onDone: () => void;
}) {
  const { state } = useApp();
  const score = attemptScore(attempt);
  const passed = score >= state.profile.passingScore;
  const missed = attempt.items.filter((i) => !i.correct).length;
  const isExam = attempt.mode === 'exam';
  const isFlashcard = attempt.mode === 'flashcard';
  const [showAll, setShowAll] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);

  const reviewQuestions = useMemo(
    () => attempt.items
      .map((item) => state.questions.find((question) => question.id === item.questionId))
      .filter((question): question is Question => Boolean(question)),
    [attempt.items, state.questions]
  );

  const breakdown = useMemo(() => {
    const map = new Map<string, { correct: number; total: number }>();
    for (const item of attempt.items) {
      const q = state.questions.find((question) => question.id === item.questionId);
      if (!q) continue;
      const entry = map.get(q.subjectId) ?? { correct: 0, total: 0 };
      entry.total += 1;
      if (item.correct) entry.correct += 1;
      map.set(q.subjectId, entry);
    }
    return [...map.entries()].map(([subjectId, v]) => ({
      subject: state.subjects.find((s) => s.id === subjectId),
      ...v,
    }));
  }, [attempt.items, state.questions, state.subjects]);

  const message =
    score >= 90
      ? 'Outstanding. You are performing at a passing level — keep this momentum.'
      : score >= state.profile.passingScore
        ? 'That is a passing score. Notice what worked, then keep the streak going.'
        : score >= state.profile.passingScore - 10
          ? 'You are close. Review the misses below — they are your fastest points to gain.'
          : 'This one was hard, but it is data, not a verdict. Review every explanation, then try again.';

  return (
    <div className="session-shell">
      <div className="result-hero">
        <Confetti show={passed && (isExam || score >= 85)} />
        <div className="result-label">{isExam ? 'Exam complete' : isFlashcard ? 'Flashcard deck complete' : 'Practice complete'}</div>
        <div className="row" style={{ justifyContent: 'center', margin: '16px 0 6px' }}>
          <Ring value={score} size={150} stroke={11} label={`${score}%`} sub={`${attempt.score}/${attempt.total}`} />
        </div>
        <div className="row gap-8" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <span className={`badge ${passed ? 'good' : 'warn'}`}>
            <Trophy size={12} /> {passed ? 'Passing range' : 'Keep building'}
          </span>
          <span className="badge neutral">{formatTime(attempt.durationSec)}</span>
          {attempt.limitSec && <span className="badge neutral">limit {formatTime(attempt.limitSec)}</span>}
        </div>
        <p className="result-message">{message}</p>
        <div className="result-actions">
          <button type="button" className="btn btn-primary" onClick={() => setShowAll(true)}>
            <BookOpen /> Review all answers
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => { void unlockAudioPlayback(); setAudioOpen(true); }}>
            <Headphones /> Listen to review
          </button>
          {missed > 0 && (
            <button type="button" className="btn btn-ghost" onClick={() => onRetryMissed()}>
              <RotateCcw /> Retry {plural(missed, 'missed item')}
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onDone}>
            Back to study
          </button>
        </div>
      </div>

      {breakdown.length > 1 && (
        <div className="card card-pad">
          <div className="card-title mb-3">By subject</div>
          <div className="stack stack-3">
            {breakdown.map(({ subject, correct, total }) => (
              <div key={subject?.id ?? 'unknown'}>
                <div className="progress-row">
                  <span className="name row gap-6">
                    {subject ? <SubjectIcon subject={subject} size={22} /> : null}
                    {subject?.name ?? 'Unknown subject'}
                  </span>
                  <span className="val">
                    {correct}/{total} · {pct(correct, total)}%
                  </span>
                </div>
                <Progress value={pct(correct, total)} tone={pct(correct, total) >= 75 ? 'good' : 'warn'} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card card-pad">
        <div className="row between mb-3">
          <div>
            <div className="card-title">Answer review</div>
            <div className="small muted mt-1">Every item, with the explanation and source.</div>
          </div>
          <div className="row gap-6">
            <span className="badge good">{attempt.total - missed} correct</span>
            <span className="badge bad">{missed} missed</span>
          </div>
        </div>
        <ReviewList items={attempt.items} />
      </div>

      <div className="row center gap-8" style={{ justifyContent: 'center' }}>
        <Link to="/" className="btn btn-ghost btn-sm">
          <Home size={14} /> Home
        </Link>
        <Link to="/progress" className="btn btn-ghost btn-sm">
          See progress
        </Link>
        <Link to="/study" className="btn btn-soft btn-sm">
          Study again
        </Link>
      </div>

      {audioOpen && (
        <AudioRunthrough
          questions={reviewQuestions}
          revealAnswers
          title="Listen to this review"
          onClose={() => setAudioOpen(false)}
        />
      )}

      <Modal
        open={showAll}
        onClose={() => setShowAll(false)}
        title="All answers"
        subtitle={`${attempt.total - missed} of ${attempt.total} correct`}
        wide
        footer={
          <button type="button" className="btn btn-primary" onClick={() => setShowAll(false)}>
            Close
          </button>
        }
      >
        <ReviewList items={attempt.items} />
      </Modal>
    </div>
  );
}
