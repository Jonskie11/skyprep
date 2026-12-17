import { describe, expect, it } from 'vitest';
import { extractReviewerQuestions, shouldUseReviewerQuestions } from './reviewer';

const STANDARD = `1. Which city is the capital of France?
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
Answer: B
Explanation: Plants use sunlight, water, and carbon dioxide to make food.`;

const INLINE = `1. Which color is the sky on a clear day? A. Red B. Blue C. Green D. Yellow
Answer: B
2. How many days are in a week? A. Five B. Six C. Seven D. Eight
Answer: C`;

const ANSWER_KEY = `1. Which hormone is known as the stress hormone?
A. Insulin
B. Cortisol
C. Thyroxine
D. Melatonin

2. Who developed the theory of operant conditioning?
A. Sigmund Freud
B. Carl Jung
C. B.F. Skinner
D. Abraham Maslow

ANSWER KEY
1. B
2. C`;

const MARKED = `1) The DSM-5-TR is published by which organization?
a) World Health Organization
b) American Psychiatric Association *
c) National Institutes of Health
d) Centers for Disease Control

2) Which test measures consistency across repeated administrations?
a) Content validity
b) Test-retest reliability
c) Face validity
d) Criterion validity
Answer - b`;

describe('extractReviewerQuestions', () => {
  it('copies numbered questions with lettered choices and answers', () => {
    const questions = extractReviewerQuestions(STANDARD);
    expect(questions).toHaveLength(2);
    expect(questions[0]).toMatchObject({
      stem: 'Which city is the capital of France?',
      choices: ['Paris', 'Rome', 'Madrid', 'Berlin'],
      answer: 0,
    });
    expect(questions[1].explanation).toContain('Plants use sunlight');
  });

  it('reads inline choices and inline answer lines', () => {
    const questions = extractReviewerQuestions(INLINE);
    expect(questions).toHaveLength(2);
    expect(questions[0].choices).toEqual(['Red', 'Blue', 'Green', 'Yellow']);
    expect(questions[0].answer).toBe(1);
    expect(questions[1].answer).toBe(2);
  });

  it('uses a separate answer key', () => {
    const questions = extractReviewerQuestions(ANSWER_KEY);
    expect(questions).toHaveLength(2);
    expect(questions[0].answer).toBe(1);
    expect(questions[1].answer).toBe(2);
  });

  it('detects marked choices and answer lines', () => {
    const questions = extractReviewerQuestions(MARKED);
    expect(questions).toHaveLength(2);
    expect(questions[0].answer).toBe(1);
    expect(questions[0].choices[1]).toBe('American Psychiatric Association');
    expect(questions[1].answer).toBe(1);
  });

  it('does not turn ordinary reading material into reviewer questions', () => {
    const notes = `Photosynthesis is the process by which plants convert light into chemical energy.
Chlorophyll is the green pigment that absorbs light.
Mitochondria is the organelle that produces ATP.`;
    const questions = extractReviewerQuestions(notes);
    expect(questions).toEqual([]);
    expect(shouldUseReviewerQuestions(notes, questions)).toBe(false);
  });

  it('prefers a reviewer when at least two complete questions are present', () => {
    const questions = extractReviewerQuestions(STANDARD);
    expect(shouldUseReviewerQuestions(STANDARD, questions)).toBe(true);
  });
});

describe('reviewer layout', () => {
  it('splits four options written on one line after the A marker', () => {
    const text = `3. Which defense mechanism pushes unacceptable thoughts out of awareness?
A. Projection B. Repression C. Displacement D. Sublimation
Answer: B`;
    const questions = extractReviewerQuestions(text);
    expect(questions).toHaveLength(1);
    expect(questions[0].choices).toEqual(['Projection', 'Repression', 'Displacement', 'Sublimation']);
    expect(questions[0].answer).toBe(1);
  });

  it('keeps a two-column reading order without mixing questions', () => {
    const text = `1. Which structure operates on the
pleasure principle?
A. The ego
B. The superego
C. The id
D. The persona
Answer: C

2. Who introduced the collective
unconscious?
A. Freud
B. Jung
C. Adler
D. Horney
Answer: B`;
    const questions = extractReviewerQuestions(text);
    expect(questions).toHaveLength(2);
    expect(questions[0].stem).toBe('Which structure operates on the pleasure principle?');
    expect(questions[1].stem).toBe('Who introduced the collective unconscious?');
  });
});

describe('true or false reviewers', () => {
  it('copies a true/false item with a text answer', () => {
    const questions = extractReviewerQuestions(`1. True or False: The id operates on the reality principle.
Answer: False`);
    expect(questions).toHaveLength(1);
    expect(questions[0].truefalse).toBe(true);
    expect(questions[0].choices).toEqual(['True', 'False']);
    expect(questions[0].choices[questions[0].answer]).toBe('False');
  });

  it('reads a T/F marker with an answer key', () => {
    const questions = extractReviewerQuestions(`1. The ego mediates between the id and superego. (T/F)
2. Repression is a defense mechanism. (T/F)

ANSWER KEY
1. T
2. T`);
    expect(questions).toHaveLength(2);
    expect(questions.every((q) => q.truefalse)).toBe(true);
    expect(questions[0].choices[questions[0].answer]).toBe('True');
  });
});
