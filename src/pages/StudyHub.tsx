import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Flame,
  Layers,
  Play,
  Sparkles,
  Timer,
  TrendingUp,
  Upload,
  Youtube,
  Zap,
} from 'lucide-react';
import { useApp } from '../store/store';
import { useSession } from '../store/session';
import { overview, subjectStats, weakestQuestions } from '../lib/stats';
import { selectQuestions } from '../lib/selection';
import { plural, uid } from '../lib/utils';
import { useToast, Progress, SectionHead, SubjectGlyph } from '../components/ui';

export function StudyHub() {
  const { state } = useApp();
  const { startSession } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const stats = overview(state);
  const active = state.subjects.filter((s) => s.active);
  const activeIds = active.map((s) => s.id);
  const subjects = subjectStats(state).filter((s) => s.subject.active);
  const weakest = [...subjects].filter((s) => s.questions > 0).sort((a, b) => a.mastery - b.mastery)[0];
  const weakQuestions = weakest
    ? (() => {
        const flagged = weakestQuestions(state, state.questions.length).filter((q) => q.subjectId === weakest.subject.id);
        return (flagged.length ? flagged : state.questions.filter((q) => q.subjectId === weakest.subject.id)).slice(0, 3);
      })()
    : [];

  const launch = (status: 'due' | 'weak' | 'bookmarked', mode: 'review' | 'drill') => {
    const picked = selectQuestions(state.questions, state.progress, state.bookmarks, {
      subjectIds: activeIds,
      status,
      count: 10,
      strategy: 'smart',
    });
    if (!picked.length) {
      toast({
        title: 'Nothing here yet',
        message:
          status === 'bookmarked'
            ? 'Bookmark a question from the bank and it will show up here.'
            : 'Answer a few questions first — your weak spots and due items will appear here.',
      });
      return;
    }
    startSession({
      id: uid('sess'),
      mode,
      label: status === 'bookmarked' ? 'Bookmarked review' : status === 'weak' ? 'Weak spots drill' : 'Daily drill',
      questionIds: picked.map((q) => q.id),
      subjectIds: activeIds,
      limitSec: null,
      startedAt: new Date().toISOString(),
    });
    navigate('/session');
  };

  const totalDue = subjects.reduce((sum, s) => sum + s.due, 0);

  return (
    <div className="page">
      <div className="page-head">
        <div className="titles">
          <div className="eyebrow">Study room</div>
          <h1 className="page-title">How do you want to study today?</h1>
          <p className="page-sub">
            Practice gently with instant feedback, flip through flashcards, or test yourself under real exam
            pressure. Every mode feeds the same progress tracker.
          </p>
        </div>
        <div className="page-actions">
          <Link to="/videos" className="btn btn-ghost">
            <Youtube /> Videos
          </Link>
          <Link to="/video" className="btn btn-ghost">
            <Sparkles /> Video questions
          </Link>
          <Link to="/upload" className="btn btn-ghost">
            <Upload /> Add material
          </Link>
        </div>
      </div>

      <div className="grid grid-4 stats-grid">
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Due for review</span>
            <span className="stat-value">{totalDue}</span>
            <span className="stat-foot">
              <Flame size={12} /> spaced repetition
            </span>
          </div>
        </div>
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Weak spots</span>
            <span className="stat-value">{stats.weakCount}</span>
            <span className="stat-foot">need another pass</span>
          </div>
        </div>
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Bookmarked</span>
            <span className="stat-value">{state.bookmarks.length}</span>
            <span className="stat-foot">saved by you</span>
          </div>
        </div>
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Active subjects</span>
            <span className="stat-value">{active.length}</span>
            <span className="stat-foot">{plural(stats.totalQuestions, 'question')} in pool</span>
          </div>
        </div>
      </div>

      <div className="grid grid-3">
        <div className="card card-pad card-hover quick-card">
          <div className="qc-icon">
            <BookOpen size={22} />
          </div>
          <div>
            <h3>Practice mode</h3>
            <p>
              One question at a time. Instant right-or-wrong feedback, a clear explanation, and the exact source
              passage behind the answer.
            </p>
          </div>
          <div className="row row-wrap gap-8 mt-1">
            <Link to="/practice" className="btn btn-primary">
              <Play /> Start practice
            </Link>
            <Link to="/practice?status=weak" className="btn btn-ghost">
              Target weak spots
            </Link>
          </div>
          <div className="meta-line">
            <Sparkles size={13} /> Smart mix adapts to what you miss
          </div>
        </div>

        <div className="card card-pad card-hover quick-card">
          <div className="qc-icon" style={{ background: 'color-mix(in srgb, #f59e0b 16%, var(--surface-solid))', color: 'var(--warn)' }}>
            <Timer size={22} />
          </div>
          <div>
            <h3>Timed exam</h3>
            <p>
              A countdown, a question navigator, flags for uncertain items, and no answers until you submit. Then a
              full review with explanations.
            </p>
          </div>
          <div className="row row-wrap gap-8 mt-1">
            <Link to="/exam" className="btn btn-primary">
              <Timer /> Set up an exam
            </Link>
            <Link to="/progress" className="btn btn-ghost">
              Past results
            </Link>
          </div>
          <div className="meta-line">
            <TrendingUp size={13} /> Scored against your passing mark of {state.profile.passingScore}%
          </div>
        </div>

        <div className="card card-pad card-hover quick-card">
          <div className="qc-icon" style={{ background: '#e0f2fe', color: '#0369a1' }}>
            <Layers size={22} />
          </div>
          <div>
            <h3>Flashcards</h3>
            <p>
              Tap a card to flip it over. The answer and explanation appear on the back, then you grade yourself and
              keep moving.
            </p>
          </div>
          <div className="row row-wrap gap-8 mt-1">
            <Link to="/flashcards" className="btn btn-primary">
              <Layers /> Start flashcards
            </Link>
            <Link to="/bank" className="btn btn-ghost">
              Edit cards
            </Link>
          </div>
          <div className="meta-line">
            <Sparkles size={13} /> Great for quick recall before the exam
          </div>
        </div>
      </div>

      <div className="grid grid-3">
        <button type="button" className="card card-pad card-hover quick-card" onClick={() => launch('due', 'drill')} style={{ textAlign: 'left' }}>
          <div className="qc-icon" style={{ background: '#e0f2fe' }}>
            <Zap size={21} />
          </div>
          <h3>Daily drill</h3>
          <p>Ten due or weak items, chosen for you. The gentlest way to keep a streak alive.</p>
          <span className="section-link">
            Start 10 questions <ArrowRight size={13} />
          </span>
        </button>
        <button type="button" className="card card-pad card-hover quick-card" onClick={() => launch('weak', 'drill')} style={{ textAlign: 'left' }}>
          <div className="qc-icon" style={{ background: 'color-mix(in srgb, #f43f5e 14%, var(--surface-solid))', color: 'var(--bad)' }}>
            <Flame size={21} />
          </div>
          <h3>Weak spots</h3>
          <p>Questions you recently missed or haven’t mastered yet. Face them while they’re fresh.</p>
          <span className="section-link">
            Practice weak spots <ArrowRight size={13} />
          </span>
        </button>
        <button type="button" className="card card-pad card-hover quick-card" onClick={() => launch('bookmarked', 'review')} style={{ textAlign: 'left' }}>
          <div className="qc-icon" style={{ background: '#efecff', color: '#6d5ce7' }}>
            <Bookmark size={21} />
          </div>
          <h3>Bookmarked</h3>
          <p>Your own shortlist of tricky or important items. Review them together in one set.</p>
          <span className="section-link">
            Review saved items <ArrowRight size={13} />
          </span>
        </button>
      </div>

      {weakest && (
        <div className="card card-pad">
          <SectionHead
            title="Suggested next"
            action={
              <Link to={`/practice?subject=${weakest.subject.id}`} className="section-link">
                Practice {weakest.subject.name} <ArrowRight size={13} />
              </Link>
            }
          />
          <div className="row between row-wrap gap-12 mt-2">
            <div className="row gap-12">
              <div className="subject-icon" style={{ ['--c' as string]: weakest.subject.color }}>
                <SubjectGlyph
                  icon={weakest.subject.icon}
                  size={21}
                  color={`color-mix(in srgb, ${weakest.subject.color} 70%, #0b2540)`}
                />
              </div>
              <div>
                <div className="card-title">{weakest.subject.name}</div>
                <div className="small muted">
                  {weakest.mastery}% mastery · {weakest.due} due · {weakest.questions} questions
                </div>
              </div>
            </div>
            <div style={{ width: 180 }}>
              <Progress value={weakest.mastery} />
            </div>
          </div>
          {weakQuestions.length > 0 && (
            <div className="stack stack-2 mt-3">
              {weakQuestions.map((q) => (
                <div key={q.id} className="row gap-8 small" style={{ alignItems: 'flex-start' }}>
                  <span className="dot-sep" style={{ marginTop: 8 }} />
                  <span className="clamp-2" style={{ color: 'var(--ink-soft)' }}>
                    {q.stem}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="card card-pad card-sky">
        <div className="row between row-wrap gap-12">
          <div className="row gap-12">
            <div className="qc-icon" style={{ background: 'rgba(255,255,255,.6)' }}>
              <Layers size={21} />
            </div>
            <div>
              <div className="card-title">Questions come from your own materials</div>
              <p className="small muted mt-1">
                Upload notes, a PDF, or a DOCX. SkyPrep turns them into board-style multiple choice items with
                explanations and source references — then you can edit anything.
              </p>
            </div>
          </div>
          <Link to="/upload" className="btn btn-primary">
            <Upload /> Upload a source
          </Link>
        </div>
      </div>
    </div>
  );
}
