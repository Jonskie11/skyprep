import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Info,
  Layers,
  Play,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Wand2,
} from 'lucide-react';
import { useApp } from '../store/store';
import { useSession } from '../store/session';
import { matchesFilters, selectQuestions, type StatusFilter } from '../lib/selection';
import { BOARD_BLUEPRINTS, BOARD_GUIDE_SOURCES, allocateBlueprintQuotas } from '../lib/boardBlueprint';
import { formatTime, plural, uid } from '../lib/utils';
import type { Difficulty, QuestionType, StudyMode } from '../types';
import { SectionHead, SubjectGlyph } from '../components/ui';

const DIFFICULTIES: { value: Difficulty | 'all'; label: string }[] = [
  { value: 'all', label: 'Any difficulty' },
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

const STATUSES: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'due', label: 'Due for review' },
  { value: 'weak', label: 'Weak spots' },
  { value: 'unseen', label: 'Not yet seen' },
  { value: 'mastered', label: 'Mastered' },
  { value: 'bookmarked', label: 'Bookmarked' },
];

const TYPES: { value: QuestionType; label: string }[] = [
  { value: 'definition', label: 'Definitions' },
  { value: 'cloze', label: 'Fill in the blank' },
  { value: 'author', label: 'Authors' },
  { value: 'acronym', label: 'Acronyms' },
  { value: 'date', label: 'Dates' },
  { value: 'truefalse', label: 'True / False' },
  { value: 'application', label: 'Application' },
  { value: 'manual', label: 'Custom' },
  { value: 'seed', label: 'Starter' },
  { value: 'imported', label: 'Imported' },
];

export function Setup({ mode }: { mode: Extract<StudyMode, 'review' | 'exam' | 'flashcard'> }) {
  const { state } = useApp();
  const { startSession } = useSession();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const active = state.subjects.filter((s) => s.active);
  const querySubject = params.get('subject');
  const queryStatus = params.get('status') as StatusFilter | null;
  const querySource = params.get('source');
  const queryAuthor = params.get('author');
  const queryBlueprint = BOARD_BLUEPRINTS.find((blueprint) => blueprint.id === params.get('blueprint'));
  const initialBlueprint = mode === 'exam' ? queryBlueprint : undefined;
  const blueprintSubjectIds = (blueprint: typeof BOARD_BLUEPRINTS[number]) =>
    blueprint.subjects
      .map((item) => active.find((subject) => subject.name.toLowerCase() === item.name.toLowerCase())?.id)
      .filter(Boolean) as string[];

  const [blueprintId, setBlueprintId] = useState(initialBlueprint?.id ?? 'custom');
  const [subjectIds, setSubjectIds] = useState<string[]>(
    initialBlueprint
      ? blueprintSubjectIds(initialBlueprint)
      : querySubject && active.some((s) => s.id === querySubject)
        ? [querySubject]
        : []
  );
  const [count, setCount] = useState(mode === 'exam' ? initialBlueprint?.totalItems ?? 50 : 20);
  const [customCount, setCustomCount] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty | 'all'>('all');
  const [status, setStatus] = useState<StatusFilter>(
    queryStatus && STATUSES.some((s) => s.value === queryStatus) ? queryStatus : 'all'
  );
  const [types, setTypes] = useState<QuestionType[]>([]);
  const [sourceId, setSourceId] = useState<string>(querySource ?? '');
  const [author, setAuthor] = useState<string>(queryAuthor ?? '');
  const [topic, setTopic] = useState('');
  const [strategy, setStrategy] = useState<'smart' | 'random'>(mode === 'exam' ? 'random' : 'smart');
  const [timeMode, setTimeMode] = useState<'auto' | 'custom'>('auto');
  const [customMinutes, setCustomMinutes] = useState(45);
  const [showFilters, setShowFilters] = useState(false);
  const [includeApplication, setIncludeApplication] = useState(mode === 'exam');
  const [error, setError] = useState('');
  const blueprint = mode === 'exam' ? BOARD_BLUEPRINTS.find((item) => item.id === blueprintId) : undefined;

  const authors = useMemo(
    () =>
      [...new Set(state.questions.filter((q) => subjectIds.includes(q.subjectId)).map((q) => q.author).filter(Boolean) as string[])].sort(),
    [state.questions, subjectIds]
  );
  const topics = useMemo(
    () =>
      [...new Set(state.questions.filter((q) => subjectIds.includes(q.subjectId)).flatMap((q) => [q.topic, ...q.tags]).filter(Boolean) as string[])].sort(),
    [state.questions, subjectIds]
  );

  const filters = {
    subjectIds,
    difficulties: difficulty === 'all' ? undefined : [difficulty],
    status,
    sourceId: sourceId || null,
    authors: author ? [author] : undefined,
    topics: topic ? [topic] : undefined,
    types: types.length ? types : undefined,
    applicationMode: mode === 'exam' && !includeApplication ? ('exclude' as const) : undefined,
  };
  const applicationAvailable = state.questions.filter((question) =>
    matchesFilters(question, state.progress, state.bookmarks, {
      ...filters,
      applicationMode: 'only',
    })
  ).length;

  const pool = state.questions.filter((q) => matchesFilters(q, state.progress, state.bookmarks, filters));
  const blueprintSubjectCounts = blueprint
    ? Object.fromEntries(
        blueprint.subjects.map((item) => {
          const subject = active.find((candidate) => candidate.name.toLowerCase() === item.name.toLowerCase());
          return [
            item.name,
            subject
              ? state.questions.filter((question) =>
                  matchesFilters(question, state.progress, state.bookmarks, {
                    ...filters,
                    subjectIds: [subject.id],
                  })
                ).length
              : 0,
          ];
        })
      )
    : {};
  const missingBlueprintSubjects = blueprint
    ? blueprint.subjects.filter((item) => !active.some((subject) => subject.name.toLowerCase() === item.name.toLowerCase()))
    : [];
  const total = Math.min(count, pool.length);
  const secondsPerQuestion = state.settings.defaultSecondsPerQuestion;
  const limitSec =
    mode === 'exam'
      ? timeMode === 'auto'
        ? total * secondsPerQuestion
        : Math.max(1, customMinutes) * 60
      : null;

  const applyBlueprint = (id: string) => {
    setBlueprintId(id);
    const next = BOARD_BLUEPRINTS.find((item) => item.id === id);
    if (!next) return;
    setSubjectIds(blueprintSubjectIds(next));
    setCount(next.totalItems);
    setCustomCount('');
    setTimeMode('auto');
    setStrategy('random');
    setError('');
  };

  const toggleSubject = (id: string) => {
    setBlueprintId('custom');
    setSubjectIds((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
    setSourceId('');
  };

  const toggleType = (t: QuestionType) => {
    setTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const start = () => {
    if (!pool.length) {
      setError('No questions match these filters. Try widening your selection.');
      return;
    }
    const quotas = blueprint ? allocateBlueprintQuotas(blueprint, total, blueprintSubjectCounts) : null;
    const chosen = quotas
      ? blueprint!.subjects.flatMap((item) => {
          const subject = active.find((candidate) => candidate.name.toLowerCase() === item.name.toLowerCase());
          const quota = subject ? quotas[item.name] ?? 0 : 0;
          if (!subject || !quota) return [];
          return selectQuestions(state.questions, state.progress, state.bookmarks, {
            ...filters,
            subjectIds: [subject.id],
            count: quota,
            strategy,
            applicationShare: mode === 'exam' && includeApplication ? 0.3 : 0,
          });
        })
      : selectQuestions(state.questions, state.progress, state.bookmarks, {
          ...filters,
          count: total,
          strategy,
          applicationShare: mode === 'exam' && includeApplication ? 0.3 : 0,
        });
    if (!chosen.length) {
      setError('No questions could be selected. Try widening your selection.');
      return;
    }
    const label =
      mode === 'exam'
        ? blueprint
          ? `${blueprint.shortName} · mock exam`
          : state.profile.examName || 'Timed exam'
        : mode === 'flashcard'
          ? 'Flashcard deck'
          : sourceId
            ? 'Source practice'
            : status === 'weak'
              ? 'Weak spots'
              : status === 'due'
                ? 'Due review'
                : 'Practice session';
    startSession({
      id: uid('sess'),
      mode,
      label,
      questionIds: chosen.map((q) => q.id),
      subjectIds,
      limitSec,
      startedAt: new Date().toISOString(),
    });
    navigate('/session');
  };

  const isExam = mode === 'exam';
  const isFlashcard = mode === 'flashcard';

  return (
    <div className="page">
      <div className="page-head">
        <div className="titles">
          <div className="eyebrow">{isExam ? 'Mock board exam' : isFlashcard ? 'Flashcard mode' : 'Practice mode'}</div>
          <h1 className="page-title">
            {isExam ? 'Set up your timed exam' : isFlashcard ? 'Build a flashcard deck' : 'Build a practice set'}
          </h1>
          <p className="page-sub">
            {isExam
              ? 'Exam conditions: a countdown, no feedback until you submit, and a full answer review afterwards.'
              : isFlashcard
                ? 'Tap each card to flip it over and reveal the answer with its explanation. Grade yourself honestly, then keep moving.'
                : 'Answer one question at a time and learn immediately from the explanation and the source behind it.'}
          </p>
        </div>
        <div className="page-actions">
          <Link to="/study" className="btn btn-ghost">
            Back to study
          </Link>
        </div>
      </div>

      <div className="grid setup-grid" style={{ alignItems: 'start' }}>
        <div className="stack stack-4">
          {isExam && (
            <div className="card card-pad stack stack-3">
              <SectionHead
                title="Board blueprint"
                action={<a className="btn-link" href={BOARD_GUIDE_SOURCES[0].href} target="_blank" rel="noreferrer">PRC TOS</a>}
              />
              <div className="row row-wrap gap-8">
                <button
                  type="button"
                  className={`chip ${blueprintId === 'custom' ? 'active' : ''}`}
                  onClick={() => setBlueprintId('custom')}
                >
                  Custom
                </button>
                {BOARD_BLUEPRINTS.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={`chip ${blueprintId === item.id ? 'active' : ''}`}
                    onClick={() => applyBlueprint(item.id)}
                  >
                    <Sparkles size={13} /> {item.shortName}
                  </button>
                ))}
              </div>
              {blueprint ? (
                <>
                  <p className="small muted" style={{ margin: 0 }}>{blueprint.note}</p>
                  <div className="stack stack-1">
                    {blueprint.subjects.map((item) => {
                      const subject = active.find((candidate) => candidate.name.toLowerCase() === item.name.toLowerCase());
                      const ready = blueprintSubjectCounts[item.name] ?? 0;
                      return (
                        <div className="row between small" key={item.name}>
                          <span>{item.name} · {item.weight}%</span>
                          <strong style={{ color: subject ? undefined : 'var(--warn, #b45309)' }}>
                            {subject ? `${ready} ready` : 'Missing subject'}
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                  {missingBlueprintSubjects.length > 0 && (
                    <div className="banner warn">
                      <AlertTriangle size={16} />
                      <span>
                        Add the missing board subjects first:{' '}
                        {missingBlueprintSubjects.map((item) => item.name).join(', ')}.{' '}
                        <Link to="/subjects" style={{ fontWeight: 700, textDecoration: 'underline' }}>Manage subjects</Link>
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <p className="small muted" style={{ margin: 0 }}>
                  Pick a PRC blueprint to set the official subject weights for your mock exam. Choose Custom to build your own.
                </p>
              )}
            </div>
          )}
          <div className="card card-pad">
            <SectionHead title="Subjects" action={<span className="badge">{subjectIds.length} selected</span>} />
            {active.length === 0 ? (
              <div className="banner warn mt-2">
                <AlertTriangle size={17} />
                <span>
                  You have no active subjects.{' '}
                  <Link to="/subjects" style={{ fontWeight: 700, textDecoration: 'underline' }}>
                    Choose subjects
                  </Link>{' '}
                  first.
                </span>
              </div>
            ) : (
              <div className="row row-wrap gap-8 mt-2">
                {active.map((subject) => (
                  <button
                    type="button"
                    key={subject.id}
                    className={`chip ${subjectIds.includes(subject.id) ? 'active' : ''}`}
                    onClick={() => toggleSubject(subject.id)}
                    aria-pressed={subjectIds.includes(subject.id)}
                  >
                    <SubjectGlyph icon={subject.icon} size={14} />
                    {subject.name}
                  </button>
                ))}
              </div>
            )}
            <div className="row row-wrap gap-8 mt-3">
              <button
                type="button"
                className="btn-link"
                onClick={() => { setBlueprintId('custom'); setSubjectIds(active.map((s) => s.id)); }}
              >
                Select all
              </button>
              <span className="dot-sep" />
              <button type="button" className="btn-link" onClick={() => { setBlueprintId('custom'); setSubjectIds([]); }}>
                Clear
              </button>
            </div>
          </div>

          <div className="card card-pad stack stack-4">
            <SectionHead title={isExam ? 'Exam length' : isFlashcard ? 'How many cards?' : 'How many questions?'} />
            <div className="row row-wrap gap-8">
              {(isExam ? [20, 50, 100] : [10, 20, 30, 50]).map((n) => (
                <button
                  type="button"
                  key={n}
                  className={`chip ${count === n && !customCount ? 'active' : ''}`}
                  onClick={() => {
                    setCount(n);
                    setCustomCount('');
                  }}
                >
                  {n} questions
                </button>
              ))}
              <div className="row gap-6">
                <input
                  className="input input-sm"
                  type="number"
                  min={1}
                  max={200}
                  placeholder="Custom"
                  style={{ width: 96 }}
                  value={customCount}
                  onChange={(e) => {
                    setCustomCount(e.target.value);
                    const n = Number(e.target.value);
                    if (n > 0) setCount(Math.min(200, Math.round(n)));
                  }}
                />
              </div>
            </div>

            {isExam && (
              <div className="stack stack-2">
                <span className="label">Time limit</span>
                <div className="row row-wrap gap-8">
                  <button
                    type="button"
                    className={`chip ${timeMode === 'auto' ? 'active' : ''}`}
                    onClick={() => setTimeMode('auto')}
                  >
                    <Clock size={13} /> Auto · {formatTime(total * secondsPerQuestion)}
                  </button>
                  <button
                    type="button"
                    className={`chip ${timeMode === 'custom' ? 'active' : ''}`}
                    onClick={() => setTimeMode('custom')}
                  >
                    Custom
                  </button>
                  {timeMode === 'custom' && (
                    <div className="row gap-6">
                      <input
                        className="input input-sm"
                        type="number"
                        min={1}
                        max={300}
                        value={customMinutes}
                        onChange={(e) => setCustomMinutes(Number(e.target.value))}
                        style={{ width: 84 }}
                      />
                      <span className="small muted">minutes</span>
                    </div>
                  )}
                </div>
                <span className="help">
                  Auto gives you {secondsPerQuestion} seconds per question. You can change that default in Settings.
                </span>
              </div>
            )}

            {isExam && (
              <div className="stack stack-2">
                <span className="label">Question style</span>
                <div className="segmented">
                  <button
                    type="button"
                    className={includeApplication ? 'active' : ''}
                    onClick={() => setIncludeApplication(true)}
                  >
                    <Sparkles size={13} style={{ display: 'inline', marginRight: 4 }} />
                    Application mix
                  </button>
                  <button
                    type="button"
                    className={!includeApplication ? 'active' : ''}
                    onClick={() => setIncludeApplication(false)}
                  >
                    <BookOpen size={13} style={{ display: 'inline', marginRight: 4 }} />
                    Memory only
                  </button>
                </div>
                <span className="help">
                  {includeApplication
                    ? applicationAvailable
                      ? `Application questions are mixed in — about 30% when enough are available. ${applicationAvailable} are ready.`
                      : 'No application questions in this pool yet. Generate questions from your notes with AI to add scenario-based items; the exam will use the closest available mix.'
                    : `Only recall questions will be selected. ${applicationAvailable} application questions are being skipped.`}
                </span>
              </div>
            )}

            <div className="stack stack-2">
              <span className="label">{isExam ? 'Question order' : 'Question selection'}</span>
              <div className="segmented">
                <button type="button" className={strategy === 'random' ? 'active' : ''} onClick={() => setStrategy('random')}>
                  <Shuffle size={13} style={{ display: 'inline', marginRight: 4 }} />
                  Random
                </button>
                <button type="button" className={strategy === 'smart' ? 'active' : ''} onClick={() => setStrategy('smart')}>
                  <Wand2 size={13} style={{ display: 'inline', marginRight: 4 }} />
                  Smart mix
                </button>
              </div>
              <span className="help">
                {strategy === 'smart'
                  ? 'Smart mix leans toward questions you have missed or haven’t seen yet.'
                  : 'Random gives you a clean, unbiased sample.'}
              </span>
            </div>
          </div>

          <div className="card card-pad">
            <div className="row between">
              <SectionHead title="Filters" />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowFilters(!showFilters)}>
                <SlidersHorizontal size={14} /> {showFilters ? 'Hide' : 'Show'}
              </button>
            </div>
            <div className="row row-wrap gap-12 mt-2">
              <div className="field flex-1" style={{ minWidth: 160 }}>
                <span className="label">Focus</span>
                <select className="select" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
                  {STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field flex-1" style={{ minWidth: 160 }}>
                <span className="label">Difficulty</span>
                <select className="select" value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty | 'all')}>
                  {DIFFICULTIES.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {showFilters && (
              <div className="stack stack-3 mt-3">
                <div className="row row-wrap gap-12">
                  <div className="field flex-1" style={{ minWidth: 180 }}>
                    <span className="label">Source</span>
                    <select className="select" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
                      <option value="">Any source</option>
                      {state.sources
                        .filter((s) => subjectIds.includes(s.subjectId))
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="field flex-1" style={{ minWidth: 160 }}>
                    <span className="label">Author / theorist</span>
                    <select className="select" value={author} onChange={(e) => setAuthor(e.target.value)}>
                      <option value="">Any author</option>
                      {authors.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field flex-1" style={{ minWidth: 160 }}>
                    <span className="label">Topic</span>
                    <select className="select" value={topic} onChange={(e) => setTopic(e.target.value)}>
                      <option value="">Any topic</option>
                      {topics.slice(0, 200).map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="field">
                  <span className="label">Question types</span>
                  <div className="row row-wrap gap-6">
                    {TYPES.map((t) => (
                      <button
                        type="button"
                        key={t.value}
                        className={`chip ${types.includes(t.value) ? 'active' : ''}`}
                        onClick={() => toggleType(t.value)}
                        style={{ padding: '5px 10px', fontSize: 11.5 }}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="stack stack-4 setup-summary">
          <div className="card card-pad card-sky stack stack-4">
            <div className="row between">
              <div className="eyebrow">Ready to begin</div>
              {isExam ? <Timer size={18} style={{ color: 'var(--accent-ink)' }} /> : <BookOpen size={18} style={{ color: 'var(--accent-ink)' }} />}
            </div>
            <div>
              <div className="stat-value" style={{ fontSize: 40 }}>
                {total}
                <small> questions</small>
              </div>
              <div className="small muted mt-1">
                {pool.length} match your filters
                {subjectIds.length > 0 ? ` · ${plural(subjectIds.length, 'subject')}` : ''}
              </div>
            </div>
            <div className="stack stack-2">
              <div className="row between small">
                <span className="muted">Time limit</span>
                <strong>{isExam ? formatTime(limitSec ?? 0) : 'Untimed'}</strong>
              </div>
              <div className="row between small">
                <span className="muted">Feedback</span>
                <strong>{isExam ? 'After submission' : isFlashcard ? 'Flip to reveal' : 'After each item'}</strong>
              </div>
              <div className="row between small">
                <span className="muted">Explanations</span>
                <strong>Always included</strong>
              </div>
              <div className="row between small">
                <span className="muted">Source references</span>
                <strong>Yes</strong>
              </div>
            </div>
            {error && (
              <div className="banner warn" style={{ alignItems: 'flex-start' }}>
                <AlertTriangle size={16} /> <span>{error}</span>
              </div>
            )}
            <button type="button" className="btn btn-primary btn-lg btn-block" onClick={start} disabled={!pool.length || !subjectIds.length}>
              {isExam ? <Timer /> : isFlashcard ? <Layers /> : <Play />}{' '}
              {isExam ? 'Start timed exam' : isFlashcard ? 'Start flashcards' : 'Start practice'}
            </button>
            <div className="row gap-6 tiny muted">
              <Info size={13} /> Progress is saved automatically.
            </div>
          </div>

          <div className="card card-pad">
            <div className="card-title mb-2">{isExam ? 'Exam tips' : isFlashcard ? 'How flashcards work' : 'How practice works'}</div>
            <ul className="stack stack-2 small muted" style={{ lineHeight: 1.55 }}>
              {(isExam
                ? [
                    'Pace yourself: about a minute per item.',
                    'Flag anything uncertain and return to it.',
                    'Unanswered items are marked wrong when time runs out.',
                    'Review every miss afterwards — that is where the growth is.',
                  ]
                : isFlashcard
                  ? [
                      'Read the question, then tap the card to flip it.',
                      'The back shows the answer and the full explanation.',
                      'Mark “Again” if you missed it, or “Got it” if you knew it.',
                      'Missed cards are waiting for you in the results screen.',
                    ]
                  : [
                      'Pick an answer to reveal the correct one instantly.',
                      'Read the explanation, then peek at the source.',
                      'Use the smart mix to target weak spots.',
                      'Bookmark tricky items to revisit later.',
                    ]
              ).map((tip) => (
                <li key={tip} className="row" style={{ alignItems: 'flex-start', gap: 8 }}>
                  <CheckCircle2 size={14} style={{ marginTop: 3, flex: 'none', color: 'var(--accent)' }} />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
