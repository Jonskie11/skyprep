import { describe, expect, it } from 'vitest';
import type { Question } from '../types';
import { emptyProgress } from './srs';
import { isApplicationQuestion, matchesFilters, selectQuestions } from './selection';
import { mulberry32 } from './utils';

function q(id: string, subjectId: string, difficulty: Question['difficulty'] = 'medium'): Question {
  return {
    id,
    subjectId,
    type: 'manual',
    stem: `Question ${id}`,
    choices: ['A', 'B', 'C', 'D'],
    answer: 0,
    explanation: 'Because.',
    difficulty,
    tags: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    origin: 'manual',
  };
}

function appQ(id: string, subjectId: string): Question {
  return { ...q(id, subjectId), type: 'application', tags: ['application'] };
}

const questions = [
  q('q1', 's1', 'easy'),
  q('q2', 's1', 'hard'),
  q('q3', 's2'),
  q('q4', 's2'),
  q('q5', 's1'),
];

describe('question filtering', () => {
  it('filters by subject', () => {
    const filtered = questions.filter((item) => matchesFilters(item, {}, [], { subjectIds: ['s1'] }));
    expect(filtered.map((item) => item.id)).toEqual(['q1', 'q2', 'q5']);
  });

  it('filters weak, mastered, and bookmarked states', () => {
    const progress = {
      q1: { ...emptyProgress(), seen: 2, level: 0, lastResult: 'wrong' as const },
      q2: { ...emptyProgress(), seen: 3, level: 5, lastResult: 'correct' as const },
    };
    expect(
      questions.filter((item) => matchesFilters(item, progress, [], { status: 'weak' })).map((i) => i.id)
    ).toEqual(['q1']);
    expect(
      questions.filter((item) => matchesFilters(item, progress, [], { status: 'mastered' })).map((i) => i.id)
    ).toEqual(['q2']);
    expect(
      questions.filter((item) => matchesFilters(item, progress, ['q3'], { status: 'bookmarked' })).map((i) => i.id)
    ).toEqual(['q3']);
  });

  it('filters application and memory-only questions', () => {
    const mixed = [q('memory', 's1'), appQ('applied', 's1')];
    expect(mixed.filter((item) => matchesFilters(item, {}, [], { applicationMode: 'exclude' })).map((item) => item.id)).toEqual(['memory']);
    expect(mixed.filter((item) => matchesFilters(item, {}, [], { applicationMode: 'only' })).map((item) => item.id)).toEqual(['applied']);
  });

  it('filters by difficulty and author', () => {
    const withAuthor = [{ ...q('a1', 's1'), author: 'Jung' }];
    expect(withAuthor.filter((item) => matchesFilters(item, {}, [], { authors: ['Jung'] }))).toHaveLength(1);
    expect(withAuthor.filter((item) => matchesFilters(item, {}, [], { authors: ['Freud'] }))).toHaveLength(0);
    expect(questions.filter((item) => matchesFilters(item, {}, [], { difficulties: ['hard'] }))).toHaveLength(1);
  });
});

describe('selectQuestions', () => {
  it('returns the requested number of unique questions', () => {
    const picked = selectQuestions(questions, {}, [], { subjectIds: ['s1'], count: 2, rand: mulberry32(7) });
    expect(picked).toHaveLength(2);
    expect(new Set(picked.map((item) => item.id)).size).toBe(2);
  });

  it('never returns more than the available pool', () => {
    const picked = selectQuestions(questions, {}, [], { subjectIds: ['s1'], count: 50 });
    expect(picked).toHaveLength(3);
  });

  it('is deterministic with a seeded random source', () => {
    const a = selectQuestions(questions, {}, [], { count: 4, strategy: 'random', rand: mulberry32(99) });
    const b = selectQuestions(questions, {}, [], { count: 4, strategy: 'random', rand: mulberry32(99) });
    expect(a.map((item) => item.id)).toEqual(b.map((item) => item.id));
  });

  it('builds a mix with application questions when requested', () => {
    const mixed = [
      q('m1', 's1'),
      q('m2', 's1'),
      q('m3', 's1'),
      q('m4', 's1'),
      q('m5', 's1'),
      q('m6', 's1'),
      appQ('a1', 's1'),
      appQ('a2', 's1'),
      appQ('a3', 's1'),
      appQ('a4', 's1'),
    ];
    const picked = selectQuestions(mixed, {}, [], {
      count: 6,
      applicationShare: 0.5,
      strategy: 'random',
      rand: mulberry32(3),
    });
    expect(picked).toHaveLength(6);
    expect(picked.filter(isApplicationQuestion)).toHaveLength(3);
  });

  it('honors memory-only selection', () => {
    const mixed = [q('m1', 's1'), q('m2', 's1'), appQ('a1', 's1')];
    const picked = selectQuestions(mixed, {}, [], { count: 10, applicationMode: 'exclude' });
    expect(picked.map((item) => item.id).sort()).toEqual(['m1', 'm2']);
  });

  it('returns an empty list when filters exclude everything', () => {
    expect(selectQuestions(questions, {}, [], { subjectIds: ['nope'], count: 5 })).toEqual([]);
  });
});
