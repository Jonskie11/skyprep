import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Clock,
  Flame,
  Heart,
  Layers,
  Play,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { useApp } from '../store/store';
import { activitySeries, overview, subjectStats } from '../lib/stats';
import { devotionFor, pepTalkOfDay, verseOfDay } from '../lib/verses';
import { attemptScore } from '../lib/selection';
import { daysUntil, formatDate, formatDuration, greeting, pct, plural } from '../lib/utils';
import { ActivityBars } from '../components/Charts';
import { Progress, Ring, SectionHead, SubjectIcon } from '../components/ui';

export function Dashboard() {
  const { state, dispatch } = useApp();
  const stats = overview(state);
  const subjects = subjectStats(state).filter((s) => s.subject.active);
  const { verse, index } = verseOfDay();
  const devotion = devotionFor(verse, index);
  const pep = pepTalkOfDay();
  const days = daysUntil(state.profile.examDate);
  const activity = activitySeries(state, 7);
  const recent = state.attempts.slice(-4).reverse();
  const name = state.profile.name || 'friend';
  const goalPct = pct(stats.todayAnswered, stats.todayGoal);
  const masteredPct = pct(stats.mastered, stats.totalQuestions);
  const isFavorite = state.verseFavorites.includes(index);
  const hasSources = state.sources.length > 0;
  const activeIds = state.subjects.filter((s) => s.active).map((s) => s.id);
  const dueInActive = subjects.reduce((sum, s) => sum + s.due, 0);

  return (
    <div className="page">
      <section className="hero">
        <div className="hero-sun" aria-hidden="true" />
        <svg className="hero-cloud hc1" viewBox="0 0 200 90" aria-hidden="true" fill="currentColor">
          <path d="M46 78c-19 0-34-13-34-29S27 20 46 20c7-11 19-18 33-18 19 0 35 12 39 29 17 0 30 10 30 23 0 14-13 24-30 24H46z" />
        </svg>
        <svg className="hero-cloud hc2" viewBox="0 0 200 90" aria-hidden="true" fill="currentColor">
          <path d="M46 78c-19 0-34-13-34-29S27 20 46 20c7-11 19-18 33-18 19 0 35 12 39 29 17 0 30 10 30 23 0 14-13 24-30 24H46z" />
        </svg>
        <div className="hero-content">
          <div className="hero-top">
            <div>
              <div className="hero-greeting">{greeting()} · {formatDate(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}</div>
              <h1 className="hero-title">
                {days !== null && days >= 0 && days <= 30
                  ? `${days === 0 ? 'Today is the day' : `${days} days to go`}, ${name}.`
                  : `Let’s make today count, ${name}.`}
              </h1>
              <p className="hero-sub">
                {stats.totalQuestions === 0
                  ? 'Add your notes and I’ll turn them into practice questions for you.'
                  : `You’ve answered ${stats.answered} of ${stats.totalQuestions} questions, with ${stats.mastered} mastered. ${dueInActive > 0 ? `${plural(dueInActive, 'question')} are ready for review today.` : 'Everything is fresh — a perfect time for a mock exam.'}`}
              </p>
              <div className="hero-actions mt-3">
                <Link to="/practice" className="btn btn-primary btn-lg">
                  <Play /> Start practice
                </Link>
                <Link to="/exam" className="btn btn-white btn-lg">
                  <Timer /> Timed exam
                </Link>
              </div>
            </div>
            <div className="hero-ring">
              <Ring value={goalPct} size={88} stroke={8} label={`${stats.todayAnswered}/${stats.todayGoal}`} sub="today" />
              <div>
                <div className="ring-label">
                  {stats.todayAnswered >= stats.todayGoal
                    ? 'Daily goal reached. Beautiful work.'
                    : `${Math.max(0, stats.todayGoal - stats.todayAnswered)} questions to hit today’s goal.`}
                </div>
                <div className="row gap-6 mt-2 tiny" style={{ color: '#3a7190', fontWeight: 700 }}>
                  <Flame size={13} /> {stats.currentStreak > 0 ? `${stats.currentStreak}-day streak` : 'Start a streak today'}
                </div>
              </div>
            </div>
          </div>
          <div className="hero-stats">
            <div className="hero-stat">
              <Target size={18} style={{ color: '#0c6c94' }} />
              <div>
                <div className="v">{masteredPct}%</div>
                <div className="l">Mastered</div>
              </div>
            </div>
            <div className="hero-stat">
              <TrendingUp size={18} style={{ color: '#0c6c94' }} />
              <div>
                <div className="v">{stats.accuracy}%</div>
                <div className="l">Accuracy</div>
              </div>
            </div>
            <div className="hero-stat">
              <Clock size={18} style={{ color: '#0c6c94' }} />
              <div>
                <div className="v">{formatDuration(stats.studyMinutes * 60)}</div>
                <div className="l">Studied</div>
              </div>
            </div>
            <Link to="/settings" className="hero-stat" style={{ color: 'inherit', textDecoration: 'none' }} title="Set your exam date">
              <CalendarDays size={18} style={{ color: '#0c6c94' }} />
              <div>
                <div className="v">{days === null ? '—' : days >= 0 ? days : 'Done'}</div>
                <div className="l">{days === null ? 'Set exam date' : days >= 0 ? 'Days left' : 'Exam passed'}</div>
              </div>
            </Link>
          </div>
        </div>
      </section>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="verse-card">
          <div className="row between">
            <div className="verse-ref">
              <Sparkles size={13} /> Today’s verse
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => dispatch({ type: 'verse/favorite', index })}
              aria-label={isFavorite ? 'Remove verse from favorites' : 'Save verse to favorites'}
              aria-pressed={isFavorite}
            >
              <Heart size={17} fill={isFavorite ? '#f43f5e' : 'none'} color={isFavorite ? '#f43f5e' : undefined} />
            </button>
          </div>
          <div className="verse-text">“{verse.text}”</div>
          <div className="verse-ref mt-2">{verse.ref} · KJV</div>
          <div className="verse-message">{verse.message}</div>
          <div className="verse-walk"><strong>Walk with God today:</strong> {devotion.walk}</div>
          <div className="verse-actions">
            <Link to="/daily" className="section-link">
              More daily light <ArrowRight size={13} />
            </Link>
          </div>
        </div>

        <div className="card card-pad stack stack-4">
          <SectionHead title="Today’s focus" action={<span className="badge">{stats.todayAnswered}/{stats.todayGoal} today</span>} />
          <Progress value={goalPct} />
          <p className="small muted" style={{ lineHeight: 1.6 }}>
            {stats.todayAnswered >= stats.todayGoal
              ? 'You hit your goal. If you have a little energy left, a short review of missed items is the best use of it.'
              : 'Small, steady reviews beat marathon cramming. Ten focused questions now will do more than you think.'}
          </p>
          <div className="row row-wrap gap-8">
            <Link to="/practice" className="btn btn-soft btn-sm">
              <Play size={14} /> Practice
            </Link>
            <Link to="/flashcards" className="btn btn-soft btn-sm">
              <Layers size={14} /> Flashcards
            </Link>
            <Link to="/practice?status=weak" className="btn btn-ghost btn-sm">
              Weak spots
            </Link>
            <Link to="/study" className="btn btn-ghost btn-sm">
              Daily drill
            </Link>
          </div>
          {subjects.some((s) => s.due > 0) && (
            <div className="focus-due-list">
              {subjects
                .filter((s) => s.due > 0)
                .sort((a, b) => b.due - a.due)
                .slice(0, 3)
                .map(({ subject, due }) => (
                  <Link to={`/practice?subject=${subject.id}`} className="focus-due" key={subject.id}>
                    <span className="dot" style={{ background: subject.color }} />
                    <span className="name">{subject.name}</span>
                    <span className="count">{due} due</span>
                  </Link>
                ))}
            </div>
          )}
          <div className="banner" style={{ marginTop: 'auto' }}>
            <Sparkles size={17} style={{ color: 'var(--accent)', flex: 'none' }} />
            <span>{pep}</span>
          </div>
        </div>
      </div>

      {!hasSources && (
        <div className="card card-pad banner" style={{ alignItems: 'flex-start' }}>
          <Upload size={20} style={{ color: 'var(--accent)', flex: 'none' }} />
          <div className="flex-1">
            <strong>Bring in your own reviewer.</strong> Upload a PDF, Word, PowerPoint, Excel, OpenDocument, RTF, HTML, or text reviewer and SkyPrep will generate
            multiple-choice questions with explanations and source references.
          </div>
          <Link to="/upload" className="btn btn-primary btn-sm">
            Upload notes
          </Link>
        </div>
      )}

      <section className="stack stack-3">
        <SectionHead
          title="Your subjects"
          action={
            <Link to="/subjects" className="section-link">
              Manage subjects <ArrowRight size={13} />
            </Link>
          }
        />
        {subjects.length === 0 ? (
          <div className="card card-pad">
            <div className="row between row-wrap gap-12">
              <div>
                <div className="card-title">No active subjects yet</div>
                <p className="small muted mt-1">Turn on the subjects you’re reviewing to start building your pool.</p>
              </div>
              <Link to="/subjects" className="btn btn-primary btn-sm">
                Choose subjects
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-auto">
            {subjects.map(({ subject, questions, sources, due, mastery, mastered }) => (
              <div className="card card-pad card-hover subject-card" key={subject.id} style={{ ['--c' as string]: subject.color }}>
                <div className="subject-head">
                  <SubjectIcon subject={subject} />
                  <div className="flex-1">
                    <div className="subject-name">{subject.name}</div>
                    <div className="subject-meta">
                      {plural(questions, 'question')} · {plural(sources, 'source')}
                    </div>
                  </div>
                  {due > 0 && <span className="badge warn">{due} due</span>}
                </div>
                <div>
                  <div className="progress-row">
                    <span className="name">Mastery</span>
                    <span className="val">{mastery}%</span>
                  </div>
                  <Progress value={mastery} />
                </div>
                <div className="row between">
                  <span className="tiny muted">{mastered} mastered</span>
                  <Link to={`/practice?subject=${subject.id}`} className="section-link">
                    Practice <ArrowRight size={13} />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-2">
        <div className="card card-pad">
          <SectionHead
            title="This week"
            action={
              <Link to="/progress" className="section-link">
                Full progress <ArrowRight size={13} />
              </Link>
            }
          />
          <ActivityBars days={activity} />
        </div>
        <div className="card card-pad">
          <SectionHead
            title="Recent sessions"
            action={
              recent.length > 0 ? (
                <Link to="/progress" className="section-link">
                  History <ArrowRight size={13} />
                </Link>
              ) : undefined
            }
          />
          {recent.length === 0 ? (
            <div className="stack stack-3 mt-2">
              <p className="small muted">Your first practice session will show up here.</p>
              <Link to="/practice" className="btn btn-soft btn-sm" style={{ alignSelf: 'flex-start' }}>
                <BookOpen size={14} /> Answer your first questions
              </Link>
            </div>
          ) : (
            <div className="stack stack-2">
              {recent.map((attempt) => {
                const score = attemptScore(attempt);
                return (
                  <div className="list-row" key={attempt.id} style={{ padding: '10px 12px' }}>
                    <span className="stat-icon" style={{ width: 32, height: 32, borderRadius: 9 }}>
                      {attempt.mode === 'exam' ? <Timer size={15} /> : <BookOpen size={15} />}
                    </span>
                    <div className="list-main">
                      <div className="list-title">{attempt.mode === 'exam' ? 'Timed exam' : attempt.mode === 'drill' ? 'Daily drill' : attempt.mode === 'flashcard' ? 'Flashcards' : 'Practice'}</div>
                      <div className="list-sub">
                        {formatDate(attempt.finishedAt, { month: 'short', day: 'numeric' })} · {attempt.total} items
                      </div>
                    </div>
                    <span className={`score-mini ${score >= state.profile.passingScore ? '' : score >= state.profile.passingScore - 10 ? 'mid' : 'low'}`}>
                      {score}%
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {activeIds.length > 0 && (
        <div className="card card-pad card-sky">
          <div className="row between row-wrap gap-12">
            <div>
              <div className="card-title">Ready for a mock exam?</div>
              <p className="small muted mt-1">
                Simulate exam conditions: {state.profile.examName || 'your board exam'}, a timer, and no feedback
                until you submit. Your result is saved to progress.
              </p>
            </div>
            <Link to="/exam" className="btn btn-primary">
              <Timer /> Set up an exam
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
