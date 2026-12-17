import { describe, expect, it } from 'vitest';
import { randomizeChoices } from './utils';

describe('randomizeChoices', () => {
  it('keeps the correct text and moves it away from the first slot', () => {
    const randomized = randomizeChoices(['Correct', 'Wrong A', 'Wrong B', 'Wrong C'], 0, () => 0);
    expect(randomized.choices).not.toEqual(['Correct', 'Wrong A', 'Wrong B', 'Wrong C']);
    expect(randomized.choices[randomized.answer]).toBe('Correct');
  });
});
