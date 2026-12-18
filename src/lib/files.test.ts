import { describe, expect, it } from 'vitest';
import { MAX_FILE_MB, normalizeImportedQuestions, parseFile, questionsToText } from './files';

describe('normalizeImportedQuestions', () => {
  it('accepts numeric answer indexes', () => {
    const result = normalizeImportedQuestions([
      { question: 'Who?', choices: ['A', 'B', 'C', 'D'], answer: 2 },
    ]);
    expect(result).toHaveLength(1);
    expect(result![0].answer).toBe(2);
  });

  it('accepts letter answers', () => {
    const result = normalizeImportedQuestions([
      { stem: 'Who?', options: ['A', 'B', 'C', 'D'], answer: 'B' },
    ]);
    expect(result![0].answer).toBe(1);
  });

  it('accepts exact choice text answers', () => {
    const result = normalizeImportedQuestions([
      { question: 'Who?', choices: ['Freud', 'Jung', 'Adler', 'Rogers'], answer: 'Jung' },
    ]);
    expect(result![0].answer).toBe(1);
  });

  it('reads a questions container object', () => {
    const result = normalizeImportedQuestions({
      questions: [{ question: 'Q', choices: ['A', 'B'], answer: 0 }],
    });
    expect(result).toHaveLength(1);
  });

  it('drops invalid entries', () => {
    const result = normalizeImportedQuestions([
      { question: 'Q', choices: ['A', 'B'], answer: 9 },
      { question: 'No choices' },
      null,
    ]);
    expect(result).toBeNull();
  });
});

describe('file size limit', () => {
  it('allows files up to 100 MB', async () => {
    expect(MAX_FILE_MB).toBe(100);
    const file = new File(['x'], 'too-big.pdf', { type: 'application/pdf' });
    Object.defineProperty(file, 'size', { value: MAX_FILE_MB * 1024 * 1024 + 1 });
    await expect(parseFile(file)).rejects.toThrow(/100 MB/);
  });
});

describe('questionsToText', () => {
  it('renders a readable source text', () => {
    const text = questionsToText([
      { stem: 'Who?', choices: ['Freud', 'Jung'], answer: 1, explanation: 'Jung.' },
    ]);
    expect(text).toContain('1. Who?');
    expect(text).toContain('B. Jung');
    expect(text).toContain('Answer: B');
  });
});

describe('plain text sources', () => {
  it('keeps line breaks, indentation, and spacing', async () => {
    const original = 'Heading\n\n  - first point\n  - second point\n\nName    Value\nA       1';
    const parsed = await parseFile(new File([original], 'notes.txt', { type: 'text/plain' }));
    expect(parsed.text).toBe(original);
  });
});
