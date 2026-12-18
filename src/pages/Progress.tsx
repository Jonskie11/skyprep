import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Clock,
  Flame,
  Play,
  Printer,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../store/store';
import { useSession } from '../store/session';
import { attemptScore } from '../lib/selection';
import { activitySeries, heatmapWeeks, overview, scoreTrend, subjectStats, weakestQuestions } from '../lib/stats';
import { formatDate, formatDuration, pct, plural, uid } from '../lib/utils';
import { printReport } from '../lib/print';
import type { Attempt } from '../types';
import { ActivityBars, Heatmap, ScoreChart } from '../components/Charts';
import { ReviewList } from '../components/ReviewList';
import { EmptyState, Modal, Progress, Ring, SectionHead, Stat, SubjectGlyph, SubjectIcon } from '../components/ui';

export function ProgressPage() {
  const { state } = useApp();
  const { startSession } = useSession();
  const navigate = useNavigate();
  const stats = overview(state);
  const subjects = subjectStats(state).filter(({ subject }) => subject.active);
  const trend = scoreTrend(state, 14);
  const weeks = heatmapWeeks(state, 13);
  const activity = activitySeries(state, 7);
  const weak = weakestQuestions(state, 6);
  const [reviewAttempt, setReviewAttempt] = useState<Attempt | null>(null);

  const examAttempts = useMemo(
    () => state.attempts.filter((a) => a.mode === 'exam').slice().reverse(),
    [state.attempts]
  );

  const startWeak = () => {
    if (!weak.length) return;
    startSession({
      id: uid('sess'),
      mode: 'review',
      label: 'Weak spots drill',
      questionIds: weak.map((q) => q.id),
      subjectIds: [...new Set(weak.map((q) => q.subjectId))],
      limitSec: null,
      startedAt: new Date().toISOString(),
    });
    navigate('/session');
  };

  return (
    <div className="page">
      <div className="page-head">
        <div className="titles">
          <div className="eyebrow">Progress</div>
          <h1 className="page-title">Look how far you’ve come</h1>
          <p className="page-sub">
            Every answered question is evidence. This page turns your effort into a picture you can act on.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void printReport()}>
            <Printer /> Print report
          </button>
          <Link to="/practice?status=weak" className="btn btn-primary">
            <Play /> Practice weak spots
          </Link>
        </div>
      </div>

      <div className="card card-pad">
        <div className="progress-hero">
          <Ring value={pct(stats.mastered, stats.totalQuestions)} size={118} stroke={9} label={`${pct(stats.mastered, stats.totalQuestions)}%`} sub="mastered" />
          <div className="grid grid-4 stats-grid flex-1" style={{ gap: 16 }}>
            <Stat label="Questions answered" value={stats.answered} foot={`of ${stats.totalQuestions} in the bank`} icon={<BookOpen size={17} />} />
            <Stat label="Accuracy" value={`${stats.accuracy}%`} foot={`${stats.totalCorrect} correct answers`} icon={<Target size={17} />} tone="good" />
            <Stat label="Study streak" value={`${stats.currentStreak}d`} foot={`best ${plural(stats.bestStreak, 'day')}`} icon={<Flame size={17} />} tone="warn" />
            <Stat label="Time studied" value={formatDuration(stats.studyMinutes * 60)} foot={plural(stats.attempts, 'session')} icon={<Clock size={17} />} />
          </div>
        </div>
      </div>

      <div className="grid grid-4 stats-grid">
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Timed exams</span>
            <span className="stat-value">{examAttempts.length}</span>
            <span className="stat-foot">completed</span>
          </div>
        </div>
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Average exam score</span>
            <span className="stat-value">{stats.avgExamScore}%</span>
            <span className="stat-foot">passing mark {state.profile.passingScore}%</span>
          </div>
        </div>
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Due for review</span>
            <span className="stat-value">{stats.dueCount}</span>
            <span className="stat-foot">spaced repetition</span>
          </div>
        </div>
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Weak spots</span>
            <span className="stat-value">{stats.weakCount}</span>
            <span className="stat-foot">worth another look</span>
          </div>
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card card-pad">
          <SectionHead title="Score trend" action={<span className="badge">{plural(trend.length, 'session')}</span>} />
          {trend.length < 2 ? (
            <div className="empty" style={{ padding: '28px 10px' }}>
              <TrendingUp size={38} className="empty-art" />
              <p className="empty-text">Complete at least two sessions to see your trend line.</p>
              <Link to="/practice" className="btn btn-soft btn-sm">
                Start a session
              </Link>
            </div>
          ) : (
            <ScoreChart points={trend} />
          )}
        </div>
        <div className="card card-pad">
          <SectionHead title="This week" action={<span className="badge">{activity.reduce((s, d) => s + d.answered, 0)} answered</span>} />
          <ActivityBars days={activity} />
          <hr className="divider" style={{ margin: '16px 0' }} />
          <div className="row between small">
            <span className="muted">Today</span>
            <strong>
              {stats.todayAnswered} / {stats.todayGoal} questions
            </strong>
          </div>
          <div className="mt-2">
            <Progress value={pct(stats.todayAnswered, stats.todayGoal)} />
          </div>
        </div>
      </div>

      <div className="card card-pad">
        <SectionHead title="Mastery by subject" action={<Link to="/subjects" className="section-link">Manage</Link>} />
        {subjects.length === 0 ? (
          <p className="small muted">No subjects yet.</p>
        ) : (
          <div className="grid grid-2" style={{ gap: '14px 26px' }}>
            {subjects.map(({ subject, mastery, answered, questions, mastered, due }) => (
              <div key={subject.id}>
                <div className="progress-row">
                  <span className="name row gap-8">
                    <SubjectIcon subject={subject} size={26} />
                    {subject.name}
                  </span>
                  <span className="val">{mastery}%</span>
                </div>
                <Progress value={mastery} tone={mastery >= 70 ? 'good' : mastery >= 35 ? '' : 'warn'} />
                <div className="meta-line mt-1">
                  <span>{mastered} mastered</span>
                  <span className="dot-sep" />
                  <span>{answered}/{questions} seen</span>
                  {due > 0 && (
                    <>
                      <span className="dot-sep" />
                      <span>{due} due</span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card card-pad">
        <SectionHead title="Consistency" action={<span className="badge">{stats.currentStreak}-day streak</span>} />
        <p className="small muted mb-3">Each square is a day. Even a few questions keeps the chain alive.</p>
        <Heatmap weeks={weeks} />
      </div>

      <div className="grid grid-2">
        <div className="card card-pad">
          <SectionHead
            title="Questions to revisit"
            action={
              weak.length > 0 ? (
                <button type="button" className="btn btn-soft btn-sm" onClick={startWeak}>
                  <Play size={13} /> Practice these
                </button>
              ) : undefined
            }
          />
          {weak.length === 0 ? (
            <p className="small muted mt-2">
              No weak spots right now. Answer some questions and anything you miss will collect here.
            </p>
          ) : (
            <div className="stack stack-2 mt-2">
              {weak.map((q) => {
                const subject = state.subjects.find((s) => s.id === q.subjectId);
                return (
                  <div key={q.id} className="list-row" style={{ padding: '10px 12px' }}>
                    <div className="list-main">
                      <div className="list-title clamp-2">{q.stem}</div>
                      <div className="list-sub">
                        <SubjectGlyph icon={subject?.icon} size={11} /> {subject?.name}
                      </div>
                    </div>
                    <Link to={`/practice?subject=${q.subjectId}&status=weak`} className="icon-btn" aria-label="Practice weak spots">
                      <Play size={15} />
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card card-pad">
          <SectionHead title="Exam history" action={<Award size={16} style={{ color: 'var(--accent)' }} />} />
          {examAttempts.length === 0 ? (
            <EmptyState
              title="No exams yet"
              text="A timed exam gives you the clearest picture of exam-day readiness."
              action={
                <Link to="/exam" className="btn btn-primary btn-sm">
                  Take a timed exam
                </Link>
              }
            />
          ) : (
            <div className="stack stack-2">
              {examAttempts.slice(0, 6).map((attempt) => {
                const score = attemptScore(attempt);
                const tone = score >= state.profile.passingScore ? '' : score >= state.profile.passingScore - 10 ? 'mid' : 'low';
                return (
                  <div key={attempt.id} className="list-row" style={{ padding: '10px 12px' }}>
                    <div className="list-main">
                      <div className="list-title">
                        {formatDate(attempt.finishedAt, { month: 'short', day: 'numeric', year: 'numeric' })}
                      </div>
                      <div className="list-sub">
                        {attempt.score}/{attempt.total} correct · {formatDuration(attempt.durationSec)}
                      </div>
                    </div>
                    <span className={`score-mini ${tone}`}>{score}%</span>
                    <button type="button" className="btn-link" onClick={() => setReviewAttempt(attempt)}>
                      Review
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="card card-pad">
        <SectionHead title="All sessions" action={<span className="badge">{state.attempts.length} total</span>} />
        {state.attempts.length === 0 ? (
          <p className="small muted mt-2">Nothing here yet — your first session is waiting.</p>
        ) : (
          <div className="table-wrap mt-2">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Mode</th>
                  <th>Items</th>
                  <th>Score</th>
                  <th>Time</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {state.attempts
                  .slice()
                  .reverse()
                  .slice(0, 20)
                  .map((attempt) => {
                    const score = attemptScore(attempt);
                    return (
                      <tr key={attempt.id}>
                        <td className="nowrap">{formatDate(attempt.finishedAt)}</td>
                        <td>
                          <span className={`badge ${attempt.mode === 'exam' ? 'warn' : attempt.mode === 'drill' ? 'violet' : 'neutral'}`}>
                            {attempt.mode === 'exam' ? 'Timed exam' : attempt.mode === 'drill' ? 'Drill' : 'Practice'}
                          </span>
                        </td>
                        <td>
                          {attempt.score}/{attempt.total}
                        </td>
                        <td>
                          <span className={`score-mini ${score >= state.profile.passingScore ? '' : score >= state.profile.passingScore - 10 ? 'mid' : 'low'}`}>
                            {score}%
                          </span>
                        </td>
                        <td className="nowrap">{formatDuration(attempt.durationSec)}</td>
                        <td>
                          <button type="button" className="btn-link" onClick={() => setReviewAttempt(attempt)}>
                            Review
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={reviewAttempt !== null}
        onClose={() => setReviewAttempt(null)}
        title="Session review"
        subtitle={
          reviewAttempt
            ? `${formatDate(reviewAttempt.finishedAt)} · ${reviewAttempt.score}/${reviewAttempt.total} correct · ${plural(reviewAttempt.total, 'item')}`
            : undefined
        }
        wide
        footer={
          <button type="button" className="btn btn-primary" onClick={() => setReviewAttempt(null)}>
            Close
          </button>
        }
      >
        {reviewAttempt && <ReviewList items={reviewAttempt.items} />}
      </Modal>
    </div>
  );
}
