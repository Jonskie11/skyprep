import { describe, expect, it } from 'vitest';
import { createSeedState } from './seed';

describe('starter question bank', () => {
  it('mixes the correct answer across multiple-choice positions', () => {
    const questions = createSeedState().questions.filter((question) => question.choices.length > 2);
    const positions = new Set(questions.map((question) => question.answer));
    expect(positions.size).toBeGreaterThan(1);
    expect(questions.every((question) => question.choices[question.answer])).toBeTruthy();
  });
});
