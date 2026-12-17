import { describe, expect, it } from 'vitest';
import { generateQuestions } from './generator';

const TEXT = `Photosynthesis is the process by which green plants convert light energy into chemical energy. Chlorophyll is the green pigment that absorbs light. Mitochondria is the organelle that produces ATP through cellular respiration. Cellular respiration is the process of releasing energy from glucose.

Carl Jung introduced the concept of the collective unconscious. B.F. Skinner developed operant conditioning. Abraham Maslow created a hierarchy of needs. Albert Bandura developed social cognitive theory.

The World Health Organization (WHO) coordinates international public health. The American Psychological Association (APA) publishes style guidelines. The National Labor Relations Commission (NLRC) hears labor disputes. The Department of Labor and Employment (DOLE) enforces labor laws. In 1948 the World Health Organization was established.`;

describe('generateQuestions', () => {
  const questions = generateQuestions({
    text: TEXT,
    source: { id: 'src_test', title: 'Test Notes', author: 'Reviewer' },
    maxQuestions: 20,
    seed: 42,
  });

  it('produces questions', () => {
    expect(questions.length).toBeGreaterThan(0);
    expect(questions.length).toBeLessThanOrEqual(20);
  });

  it('returns unique choices and a valid answer for every question type', () => {
    for (const q of questions) {
      const expected = q.type === 'truefalse' ? 2 : 4;
      expect(q.choices).toHaveLength(expected);
      expect(new Set(q.choices.map((c) => c.toLowerCase())).size).toBe(expected);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(expected);
      expect(q.explanation.length).toBeGreaterThan(10);
      expect(q.excerpt.length).toBeGreaterThan(10);
    }
  });

  it('does not repeat a stem', () => {
    const stems = questions.map((q) => q.stem.toLowerCase());
    expect(new Set(stems).size).toBe(stems.length);
  });

  it('covers multiple question types', () => {
    const types = new Set(questions.map((q) => q.type));
    expect(types.has('definition')).toBe(true);
    expect(types.has('author')).toBe(true);
    expect(types.has('acronym')).toBe(true);
    expect(types.has('date')).toBe(true);
    expect(types.has('truefalse')).toBe(true);
    expect(types.has('cloze')).toBe(true);
  });

  it('includes the source title in explanations', () => {
    expect(questions.every((q) => q.explanation.includes('Test Notes'))).toBe(true);
  });

  it('returns no questions for missing text instead of throwing', () => {
    expect(() =>
      generateQuestions({
        text: undefined as unknown as string,
        source: { id: 'src_missing', title: 'Missing' },
      })
    ).not.toThrow();
    expect(
      generateQuestions({
        text: undefined as unknown as string,
        source: { id: 'src_missing', title: 'Missing' },
      })
    ).toEqual([]);
  });

  it('is deterministic for a fixed seed', () => {
    const again = generateQuestions({
      text: TEXT,
      source: { id: 'src_test', title: 'Test Notes' },
      maxQuestions: 20,
      seed: 42,
    });
    expect(again.map((q) => q.stem)).toEqual(questions.map((q) => q.stem));
  });

  it('never leaks the correct cloze answer inside the stem', () => {
    for (const q of questions.filter((item) => item.type === 'cloze')) {
      const answer = q.choices[q.answer].toLowerCase();
      expect(q.stem.toLowerCase()).not.toContain(answer);
      expect(q.stem).toContain('_____');
    }
  });
});

const REVIEWER_TEXT = `1. Which city is the capital of France?
A. Paris
B. Rome
C. Madrid
D. Berlin
Answer: A

2. Which process do plants use to make food?
A. Respiration
B. Photosynthesis
C. Digestion
D. Transpiration
Answer: B`;

describe('generateQuestions with an uploaded reviewer', () => {
  it('copies the reviewer questions instead of inventing new ones', () => {
    const reviewerQuestions = generateQuestions({
      text: REVIEWER_TEXT,
      source: { id: 'src_reviewer', title: 'Psychology Reviewer' },
      maxQuestions: 10,
      seed: 7,
    });
    expect(reviewerQuestions).toHaveLength(2);
    expect(reviewerQuestions.every((q) => q.type === 'imported')).toBe(true);
    expect(reviewerQuestions[0].stem).toBe('Which city is the capital of France?');
    expect(new Set(reviewerQuestions[0].choices)).toEqual(new Set(['Paris', 'Rome', 'Madrid', 'Berlin']));
    expect(reviewerQuestions[0].choices[reviewerQuestions[0].answer]).toBe('Paris');
    expect(reviewerQuestions[1].choices[reviewerQuestions[1].answer]).toBe('Photosynthesis');
  });

  it('still generates original questions from reading material', () => {
    const generated = generateQuestions({
      text: TEXT,
      source: { id: 'src_reading', title: 'Reading Notes' },
      maxQuestions: 10,
      seed: 7,
    });
    expect(generated.length).toBeGreaterThan(0);
    expect(generated.every((q) => q.type !== 'imported')).toBe(true);
  });
});
