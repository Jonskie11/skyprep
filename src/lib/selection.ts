import type { Attempt, Difficulty, Question, QuestionProgress, QuestionType } from '../types';
import { isDue } from './srs';

export type StatusFilter = 'all' | 'unseen' | 'weak' | 'mastered' | 'bookmarked' | 'due';

export interface SelectionOptions {
  subjectIds?: string[];
  count: number;
  authors?: string[];
  topics?: string[];
  difficulties?: Difficulty[];
  types?: QuestionType[];
  status?: StatusFilter;
  sourceId?: string | null;
  strategy?: 'smart' | 'random';
  applicationMode?: 'any' | 'only' | 'exclude';
  applicationShare?: number;
  rand?: () => number;
}

export function isApplicationQuestion(q: Pick<Question, 'type' | 'tags'>): boolean {
  return q.type === 'application' || (q.tags ?? []).some((tag) => tag.toLowerCase().includes('application'));
}

export function matchesFilters(
  q: Question,
  progress: Record<string, QuestionProgress>,
  bookmarks: string[],
  opts: Omit<SelectionOptions, 'count' | 'strategy' | 'rand'>
): boolean {
  if (opts.subjectIds?.length && !opts.subjectIds.includes(q.subjectId)) return false;
  if (opts.sourceId && q.sourceId !== opts.sourceId) return false;
  if (opts.authors?.length && (!q.author || !opts.authors.includes(q.author))) return false;
  if (opts.topics?.length) {
    const haystack = [q.topic, ...q.tags].filter(Boolean).map((t) => t!.toLowerCase());
    if (!opts.topics.some((t) => haystack.includes(t.toLowerCase()))) return false;
  }
  if (opts.difficulties?.length && !opts.difficulties.includes(q.difficulty)) return false;
  if (opts.types?.length && !opts.types.includes(q.type)) return false;
  const application = isApplicationQuestion(q);
  if (opts.applicationMode === 'only' && !application) return false;
  if (opts.applicationMode === 'exclude' && application) return false;
  const p = progress[q.id];
  switch (opts.status) {
    case 'unseen':
      return !p || p.seen === 0;
    case 'weak':
      return !!p && p.seen > 0 && (p.lastResult === 'wrong' || p.level <= 1);
    case 'mastered':
      return !!p && p.level >= 4;
    case 'bookmarked':
      return bookmarks.includes(q.id);
    case 'due':
      return isDue(p);
    default:
      return true;
  }
}

function weightFor(q: Question, progress: Record<string, QuestionProgress>, bookmarks: string[]): number {
  const p = progress[q.id];
  let weight = 1;
  if (!p || p.seen === 0) weight += 1.6;
  if (isDue(p)) weight += 1.8;
  if (p?.lastResult === 'wrong') weight += 2.4;
  if (p) weight += (5 - p.level) * 0.55;
  if (bookmarks.includes(q.id)) weight += 0.4;
  if (q.difficulty === 'hard') weight += 0.3;
  return weight;
}

function drawQuestions(
  pool: Question[],
  count: number,
  strategy: 'smart' | 'random' | undefined,
  progress: Record<string, QuestionProgress>,
  bookmarks: string[],
  rand: () => number
): Question[] {
  if (count <= 0 || !pool.length) return [];
  if (strategy === 'random') {
    const copy = pool.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, count);
  }
  const remaining = pool.slice();
  const picked: Question[] = [];
  while (picked.length < count && remaining.length) {
    const weights = remaining.map((q) => weightFor(q, progress, bookmarks));
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = rand() * total;
    let index = 0;
    for (let i = 0; i < remaining.length; i++) {
      roll -= weights[i];
      if (roll <= 0) {
        index = i;
        break;
      }
    }
    picked.push(remaining[index]);
    remaining.splice(index, 1);
  }
  return picked;
}

export function selectQuestions(
  questions: Question[],
  progress: Record<string, QuestionProgress>,
  bookmarks: string[],
  opts: SelectionOptions
): Question[] {
  const rand = opts.rand ?? Math.random;
  const pool = questions.filter((q) => matchesFilters(q, progress, bookmarks, opts));
  if (!pool.length) return [];
  const count = Math.min(opts.count, pool.length);
  const share = Math.min(1, Math.max(0, opts.applicationShare ?? 0));
  if (share > 0) {
    const applicationPool = pool.filter(isApplicationQuestion);
    if (applicationPool.length) {
      const applicationCount = Math.min(applicationPool.length, Math.max(1, Math.round(count * share)));
      const application = drawQuestions(
        applicationPool,
        applicationCount,
        opts.strategy,
        progress,
        bookmarks,
        rand
      );
      const used = new Set(application.map((q) => q.id));
      const rest = drawQuestions(
        pool.filter((q) => !isApplicationQuestion(q)),
        count - application.length,
        opts.strategy,
        progress,
        bookmarks,
        rand
      );
      if (rest.length < count - application.length) {
        const extra = drawQuestions(
          applicationPool.filter((q) => !used.has(q.id)),
          count - application.length - rest.length,
          opts.strategy,
          progress,
          bookmarks,
          rand
        );
        rest.push(...extra);
      }
      const mixed = [...application, ...rest];
      for (let i = mixed.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
      }
      return mixed;
    }
  }
  return drawQuestions(pool, count, opts.strategy, progress, bookmarks, rand);
}

export function attemptScore(attempt: Attempt): number {
  return attempt.total ? Math.round((attempt.score / attempt.total) * 100) : 0;
}

export function passLabel(score: number, passing: number): { label: string; tone: 'good' | 'warn' } {
  if (score >= passing) return { label: 'Passed', tone: 'good' };
  if (score >= passing - 10) return { label: 'Almost there', tone: 'warn' };
  return { label: 'Keep building', tone: 'warn' };
}
