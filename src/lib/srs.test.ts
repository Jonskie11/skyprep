import { describe, expect, it } from 'vitest';
import { applyResult, emptyProgress, isDue, masteryPercent } from './srs';

describe('spaced repetition', () => {
  it('advances mastery on a correct answer and schedules a review', () => {
    const now = new Date('2026-05-01T09:00:00Z');
    const first = applyResult(undefined, true, now);
    expect(first.level).toBe(1);
    expect(first.seen).toBe(1);
    expect(first.correct).toBe(1);
    expect(first.streak).toBe(1);
    expect(first.lastResult).toBe('correct');
    expect(new Date(first.dueAt!).getTime()).toBe(now.getTime() + 86_400_000);
  });

  it('resets the level and makes the item due immediately after a miss', () => {
    const now = new Date('2026-05-01T09:00:00Z');
    const strong = { ...emptyProgress(), level: 4, streak: 5, seen: 8, correct: 7 };
    const after = applyResult(strong, false, now);
    expect(after.level).toBe(0);
    expect(after.streak).toBe(0);
    expect(after.lastResult).toBe('wrong');
    expect(new Date(after.dueAt!).getTime()).toBe(now.getTime());
    expect(isDue(after, now)).toBe(true);
  });

  it('caps mastery at five', () => {
    let progress = emptyProgress();
    for (let i = 0; i < 9; i++) progress = applyResult(progress, true);
    expect(progress.level).toBe(5);
    expect(masteryPercent(progress)).toBe(100);
  });
});
