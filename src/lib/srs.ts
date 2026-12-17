import type { QuestionProgress } from '../types';

export const MAX_LEVEL = 5;
/** Days until the next review, indexed by mastery level. */
export const LEVEL_INTERVALS = [0, 1, 3, 7, 14, 30];

export function emptyProgress(): QuestionProgress {
  return {
    seen: 0,
    correct: 0,
    streak: 0,
    level: 0,
    lastResult: null,
    lastSeen: null,
    dueAt: null,
  };
}

export function applyResult(
  prev: QuestionProgress | undefined,
  correct: boolean,
  now: Date = new Date()
): QuestionProgress {
  const base = prev ?? emptyProgress();
  const level = correct ? Math.min(MAX_LEVEL, base.level + 1) : 0;
  const interval = correct ? LEVEL_INTERVALS[level] : 0;
  const due = new Date(now.getTime() + interval * 86_400_000);
  return {
    seen: base.seen + 1,
    correct: base.correct + (correct ? 1 : 0),
    streak: correct ? base.streak + 1 : 0,
    level,
    lastResult: correct ? 'correct' : 'wrong',
    lastSeen: now.toISOString(),
    dueAt: due.toISOString(),
  };
}

export function masteryPercent(progress: QuestionProgress | undefined): number {
  if (!progress) return 0;
  return Math.round((progress.level / MAX_LEVEL) * 100);
}

export function isDue(progress: QuestionProgress | undefined, now: Date = new Date()): boolean {
  if (!progress) return true;
  if (!progress.dueAt) return true;
  return new Date(progress.dueAt).getTime() <= now.getTime();
}

export function accuracy(progress: QuestionProgress | undefined): number | null {
  if (!progress || progress.seen === 0) return null;
  return Math.round((progress.correct / progress.seen) * 100);
}
