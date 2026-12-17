import type { AppState, DayActivity, Question, Subject } from '../types';
import { attemptScore } from './selection';
import { isDue, masteryPercent } from './srs';
import { dayKeyOffset, pct, todayKey } from './utils';

export interface SubjectStat {
  subject: Subject;
  questions: number;
  sources: number;
  answered: number;
  mastered: number;
  due: number;
  accuracy: number;
  mastery: number;
}

export function subjectStats(state: AppState): SubjectStat[] {
  return state.subjects.map((subject) => {
    const questions = state.questions.filter((q) => q.subjectId === subject.id);
    const sources = state.sources.filter((s) => s.subjectId === subject.id).length;
    let answered = 0;
    let mastered = 0;
    let due = 0;
    let correct = 0;
    let seen = 0;
    for (const q of questions) {
      const p = state.progress[q.id];
      if (p && p.seen > 0) {
        answered += 1;
        seen += p.seen;
        correct += p.correct;
      }
      if (p && p.level >= 4) mastered += 1;
      if (isDue(p)) due += 1;
    }
    const masteryValues = questions.map((q) => masteryPercent(state.progress[q.id]));
    return {
      subject,
      questions: questions.length,
      sources,
      answered,
      mastered,
      due,
      accuracy: pct(correct, seen),
      mastery: masteryValues.length
        ? Math.round(masteryValues.reduce((a, b) => a + b, 0) / masteryValues.length)
        : 0,
    };
  });
}

export interface Overview {
  totalQuestions: number;
  answered: number;
  mastered: number;
  accuracy: number;
  studyMinutes: number;
  currentStreak: number;
  bestStreak: number;
  attempts: number;
  avgExamScore: number;
  dueCount: number;
  weakCount: number;
  todayAnswered: number;
  todayGoal: number;
  totalSeen: number;
  totalCorrect: number;
}

export function currentStreak(activity: Record<string, DayActivity>): number {
  let streak = 0;
  const has = (offset: number) => (activity[dayKeyOffset(offset)]?.answered ?? 0) > 0;
  if (!has(0) && !has(-1)) return 0;
  let offset = has(0) ? 0 : -1;
  while (has(offset)) {
    streak += 1;
    offset -= 1;
  }
  return streak;
}

export function bestStreak(activity: Record<string, DayActivity>): number {
  const keys = Object.keys(activity)
    .filter((k) => (activity[k]?.answered ?? 0) > 0)
    .sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const key of keys) {
    const [y, m, d] = key.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    if (prev && Math.round((date.getTime() - prev.getTime()) / 86_400_000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    best = Math.max(best, run);
    prev = date;
  }
  return best;
}

export function overview(state: AppState): Overview {
  const totalQuestions = state.questions.length;
  let seen = 0;
  let correct = 0;
  let mastered = 0;
  let due = 0;
  let weak = 0;
  for (const q of state.questions) {
    const p = state.progress[q.id];
    if (p) {
      seen += p.seen;
      correct += p.correct;
      if (p.level >= 4) mastered += 1;
      if (p.seen > 0 && (p.lastResult === 'wrong' || p.level <= 1)) weak += 1;
    }
    if (isDue(p)) due += 1;
  }
  const examAttempts = state.attempts.filter((a) => a.mode === 'exam');
  const avgExamScore = examAttempts.length
    ? Math.round(examAttempts.reduce((sum, a) => sum + attemptScore(a), 0) / examAttempts.length)
    : 0;
  const studyMinutes = Object.values(state.activity).reduce((sum, d) => sum + d.minutes, 0);
  const today = state.activity[todayKey()];
  const answeredQuestions = state.questions.filter((q) => (state.progress[q.id]?.seen ?? 0) > 0).length;
  return {
    totalQuestions,
    answered: answeredQuestions,
    mastered,
    accuracy: pct(correct, seen),
    studyMinutes: Math.round(studyMinutes),
    currentStreak: currentStreak(state.activity),
    bestStreak: bestStreak(state.activity),
    attempts: state.attempts.length,
    avgExamScore,
    dueCount: due,
    weakCount: weak,
    todayAnswered: today?.answered ?? 0,
    todayGoal: state.profile.dailyGoal,
    totalSeen: seen,
    totalCorrect: correct,
  };
}

export interface DayPoint {
  key: string;
  label: string;
  answered: number;
  correct: number;
  minutes: number;
}

export function activitySeries(state: AppState, days: number): DayPoint[] {
  const out: DayPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const key = dayKeyOffset(-i);
    const d = state.activity[key];
    const [, m, day] = key.split('-');
    out.push({
      key,
      label: `${m}/${day}`,
      answered: d?.answered ?? 0,
      correct: d?.correct ?? 0,
      minutes: d?.minutes ?? 0,
    });
  }
  return out;
}

export function heatmapWeeks(state: AppState, weeks = 13): { key: string; answered: number; label: string }[][] {
  const days: { key: string; answered: number; label: string }[] = [];
  const total = weeks * 7;
  for (let i = total - 1; i >= 0; i--) {
    const key = dayKeyOffset(-i);
    days.push({ key, answered: state.activity[key]?.answered ?? 0, label: key });
  }
  const columns: { key: string; answered: number; label: string }[][] = [];
  for (let i = 0; i < days.length; i += 7) columns.push(days.slice(i, i + 7));
  return columns;
}

export function scoreTrend(state: AppState, limit = 12) {
  return state.attempts
    .slice(-limit)
    .map((a) => ({
      id: a.id,
      pct: attemptScore(a),
      date: a.finishedAt,
      mode: a.mode,
      total: a.total,
    }));
}

export function weakestQuestions(state: AppState, limit = 8): Question[] {
  return state.questions
    .filter((q) => {
      const p = state.progress[q.id];
      return p && p.seen > 0 && (p.lastResult === 'wrong' || p.level <= 1);
    })
    .sort((a, b) => {
      const pa = state.progress[a.id];
      const pb = state.progress[b.id];
      return (pa?.level ?? 0) - (pb?.level ?? 0) || (pb?.seen ?? 0) - (pa?.seen ?? 0);
    })
    .slice(0, limit);
}
