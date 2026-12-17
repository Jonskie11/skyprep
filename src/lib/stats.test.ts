import { describe, expect, it } from 'vitest';
import { createSeedState } from '../store/seed';
import { activitySeries, bestStreak, currentStreak, overview, subjectStats, weakestQuestions } from './stats';
import { dayKeyOffset } from './utils';

describe('streaks', () => {
  it('counts consecutive days ending today', () => {
    const activity = {
      [dayKeyOffset(0)]: { answered: 3, correct: 2, minutes: 5 },
      [dayKeyOffset(-1)]: { answered: 4, correct: 3, minutes: 7 },
      [dayKeyOffset(-2)]: { answered: 1, correct: 1, minutes: 2 },
      [dayKeyOffset(-4)]: { answered: 9, correct: 9, minutes: 9 },
    };
    expect(currentStreak(activity)).toBe(3);
    expect(bestStreak(activity)).toBe(3);
  });

  it('keeps yesterday’s streak alive before studying today', () => {
    const activity = {
      [dayKeyOffset(-1)]: { answered: 4, correct: 3, minutes: 7 },
      [dayKeyOffset(-2)]: { answered: 1, correct: 1, minutes: 2 },
    };
    expect(currentStreak(activity)).toBe(2);
  });

  it('is zero when nothing was studied recently', () => {
    expect(currentStreak({ [dayKeyOffset(-5)]: { answered: 3, correct: 2, minutes: 2 } })).toBe(0);
    expect(bestStreak({})).toBe(0);
  });
});

describe('overview', () => {
  it('summarises a fresh state', () => {
    const state = createSeedState();
    const stats = overview(state);
    expect(stats.totalQuestions).toBe(state.questions.length);
    expect(stats.answered).toBe(0);
    expect(stats.accuracy).toBe(0);
    expect(stats.mastered).toBe(0);
    expect(stats.dueCount).toBe(state.questions.length);
    expect(stats.todayGoal).toBe(20);
  });

  it('reflects seen and mastered questions', () => {
    const state = createSeedState();
    const [first, second] = state.questions;
    state.progress[first.id] = {
      seen: 3,
      correct: 3,
      streak: 3,
      level: 5,
      lastResult: 'correct',
      lastSeen: new Date().toISOString(),
      dueAt: new Date(Date.now() + 86_400_000).toISOString(),
    };
    state.progress[second.id] = {
      seen: 2,
      correct: 0,
      streak: 0,
      level: 0,
      lastResult: 'wrong',
      lastSeen: new Date().toISOString(),
      dueAt: new Date().toISOString(),
    };
    const stats = overview(state);
    expect(stats.answered).toBe(2);
    expect(stats.mastered).toBe(1);
    expect(stats.weakCount).toBe(1);
    expect(stats.accuracy).toBe(60);
  });

  it('counts early-level correct questions as weak until they are reviewed again', () => {
    const state = createSeedState();
    const question = state.questions[0];
    state.progress[question.id] = {
      seen: 1,
      correct: 1,
      streak: 1,
      level: 1,
      lastResult: 'correct',
      lastSeen: new Date().toISOString(),
      dueAt: new Date(Date.now() + 86_400_000).toISOString(),
    };
    expect(overview(state).weakCount).toBe(1);
    expect(weakestQuestions(state).map((q) => q.id)).toEqual([question.id]);
  });

  it('produces a seven day activity series ending today', () => {
    const state = createSeedState();
    state.activity[dayKeyOffset(0)] = { answered: 6, correct: 5, minutes: 12 };
    const series = activitySeries(state, 7);
    expect(series).toHaveLength(7);
    expect(series[6].key).toBe(dayKeyOffset(0));
    expect(series[6].answered).toBe(6);
  });
});

describe('subjectStats', () => {
  it('returns one entry per subject with counts', () => {
    const state = createSeedState();
    const stats = subjectStats(state);
    expect(stats).toHaveLength(state.subjects.length);
    const personality = stats.find((s) => s.subject.id === 'sub_personality');
    expect(personality?.questions).toBe(6);
    expect(personality?.sources).toBe(1);
  });
});
