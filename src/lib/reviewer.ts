import type { Difficulty } from '../types';
import { truncate } from './utils';

export interface ReviewerQuestion {
  number?: number;
  stem: string;
  choices: string[];
  answer: number;
  explanation?: string;
  excerpt: string;
  difficulty: Difficulty;
  tags: string[];
  truefalse: boolean;
}

const QUESTION_START = /^\s*(?:Q(?:uestion)?\s*)?(\d{1,3})\s*[.)\-:]\s+(.+)$/i;
const CHOICE_LINE = /^\s*\(?([A-Ha-h])\)?[.)\-:]\s+(.+)$/;
const ANSWER_LINE = /^\s*(?:correct\s+)?(?:answer|ans|key)\s*[:\-]?\s*\(?([A-Ha-h])\)?(?:\s*[.)\-:]\s*(.+))?$/i;
const TF_ANSWER_LINE = /^\s*(?:correct\s+)?(?:answer|ans|key)\s*[:\-]?\s*\(?(true|false|t|f)\)?\b/i;
const EXPLANATION_LINE = /^\s*(?:explanation|rationale|reason|why)\s*[:\-]\s*(.+)$/i;
const ANSWER_KEY_HEADING = /^\s*(?:answer\s*key|answers?|key)\s*[:\-]?\s*/im;
const INLINE_CHOICE = /(?:^|\s)\(?([A-H])\)?[.)]\s+/g;

const REVIEWER_SIGNAL =
  /\b(?:answer\s*key|multiple\s*choice|choose\s+the\s+(?:best|correct)|reviewer|pre[-\s]?test|post[-\s]?test|practice\s+(?:test|exam)|mock\s+(?:exam|test)|quiz|exam)\b/i;

const norm = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

function parseAnswerKey(text: string): Map<number, string> {
  const key = new Map<number, string>();
  const heading = text.match(ANSWER_KEY_HEADING);
  const tail = heading?.index !== undefined ? text.slice(heading.index + heading[0].length) : '';

  const addPairs = (source: string) => {
    for (const match of source.matchAll(/\b(\d{1,3})\s*[.)\-:]\s*\(?([A-Ha-h]|[TtFf])\)?(?=\s|$|[,;])/g)) {
      key.set(Number(match[1]), match[2].toUpperCase());
    }
  };

  if (tail) {
    addPairs(tail);
  } else {
    for (const line of text.split('\n')) {
      if (/^\s*(?:\d{1,3}\s*[.)\-:]\s*(?:[A-Ha-h]|[TtFf])\s*[,;]?\s*)+$/i.test(line)) addPairs(line);
    }
  }
  return key;
}

function parseInlineChoices(raw: string): { stem: string; choices: string[] } | null {
  const joined = raw.replace(/\s+/g, ' ').trim();
  const markers = [...joined.matchAll(INLINE_CHOICE)];
  if (markers.length < 2) return null;
  const firstA = markers.find((m) => m[1].toUpperCase() === 'A');
  if (!firstA) return null;
  const fromA = markers.filter((m) => (m.index ?? 0) >= (firstA.index ?? 0));
  const letters = fromA.map((m) => m[1].toUpperCase()).join('');
  if (!/^A[B-H]+$/.test(letters)) return null;
  const stem = joined.slice(0, firstA.index).trim();
  if (stem.length < 8) return null;
  const choices = fromA.map((m, i) => {
    const start = (m.index ?? 0) + m[0].length;
    const end = fromA[i + 1]?.index ?? joined.length;
    return joined.slice(start, end).trim();
  });
  if (choices.some((c) => !c)) return null;
  return { stem, choices };
}

function splitChoiceLine(letter: string, text: string): string[] | null {
  const combined = `${letter}. ${text}`;
  const markers = [...combined.matchAll(INLINE_CHOICE)];
  if (markers.length < 2) return null;
  const letters = markers.map((m) => m[1].toUpperCase()).join('');
  if (!/^A[B-H]+$/.test(letters)) return null;
  return markers.map((m, i) => {
    const start = (m.index ?? 0) + m[0].length;
    const end = markers[i + 1]?.index ?? combined.length;
    return combined.slice(start, end).trim();
  });
}

function resolveAnswer(
  letter: string | null,
  answerText: string,
  choices: string[]
): number {
  if (letter) {
    const upper = letter.toUpperCase();
    if (upper === 'TRUE' || upper === 'T') {
      const index = choices.findIndex((choice) => choice.trim().toLowerCase() === 'true');
      if (index >= 0) return index;
    }
    if (upper === 'FALSE' || upper === 'F') {
      const index = choices.findIndex((choice) => choice.trim().toLowerCase() === 'false');
      if (index >= 0) return index;
    }
    const index = upper.charCodeAt(0) - 65;
    if (index >= 0 && index < choices.length) return index;
  }
  const wanted = answerText.trim().toLowerCase();
  if (wanted) {
    const exact = choices.findIndex((choice) => choice.toLowerCase() === wanted);
    if (exact >= 0) return exact;
    const starts = choices.findIndex((choice) => choice.toLowerCase().startsWith(wanted));
    if (starts >= 0) return starts;
    const contains = choices.findIndex(
      (choice) => wanted.includes(choice.toLowerCase()) || choice.toLowerCase().includes(wanted)
    );
    if (contains >= 0) return contains;
  }
  return -1;
}

function parseBlock(
  number: number | undefined,
  lines: string[],
  answerKey: Map<number, string>
): ReviewerQuestion | null {
  const stemLines: string[] = [];
  const choices: string[] = [];
  let answerLetter: string | null = null;
  let answerText = '';
  let explanation = '';
  let sawChoice = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const tfAnswer = line.match(TF_ANSWER_LINE);
    if (tfAnswer) {
      answerLetter = tfAnswer[1].toUpperCase();
      continue;
    }

    const answer = line.match(ANSWER_LINE);
    if (answer) {
      answerLetter = answer[1]?.toUpperCase() ?? null;
      answerText = answer[2]?.trim() ?? '';
      continue;
    }

    const why = line.match(EXPLANATION_LINE);
    if (why) {
      explanation = why[1].trim();
      continue;
    }

    const choice = line.match(CHOICE_LINE);
    if (choice) {
      sawChoice = true;
      const inlineChoices = splitChoiceLine(choice[1].toUpperCase(), choice[2]);
      if (inlineChoices) choices.push(...inlineChoices);
      else choices.push(choice[2].trim());
      continue;
    }

    if (sawChoice && choices.length && !/^[-–—]/.test(line)) {
      choices[choices.length - 1] = `${choices[choices.length - 1]} ${line}`.trim();
    } else {
      stemLines.push(line);
    }
  }

  let stem = stemLines.join(' ').replace(/\s+/g, ' ').trim();
  let parsedChoices = choices;

  const trueFalsePrompt = /(?:true\s*(?:or|\/)\s*false|\(\s*t\s*\/\s*f\s*\)|\(\s*true\s*\/\s*false\s*\)|\bT\s*\/\s*F\b)/i.test(stem);
  if (parsedChoices.length < 2) {
    const inline = parseInlineChoices(stem);
    if (inline) {
      stem = inline.stem;
      parsedChoices = inline.choices;
    }
  }
  const trueFalseChoices =
    parsedChoices.length === 2 &&
    parsedChoices.every((choice) => /^(true|false)$/i.test(choice.trim()));
  if (trueFalsePrompt && parsedChoices.length < 2) {
    parsedChoices = ['True', 'False'];
  }

  const inlineAnswer = stem.match(/\(([A-Ha-h])\)\s*$/);
  if (inlineAnswer) {
    answerLetter = inlineAnswer[1].toUpperCase();
    stem = stem.slice(0, inlineAnswer.index).trim();
  }

  // Some reviewers mark the correct option with an asterisk or check mark.
  const marked = parsedChoices.findIndex((choice) => /[*✓✔]\s*$/.test(choice));
  if (marked >= 0) {
    parsedChoices[marked] = parsedChoices[marked].replace(/[*✓✔]\s*$/, '').trim();
    if (answerLetter === null) answerLetter = String.fromCharCode(65 + marked);
  }

  if (number !== undefined && answerLetter === null) {
    answerLetter = answerKey.get(number) ?? null;
  }

  const answer = resolveAnswer(answerLetter, answerText, parsedChoices);
  if (answer < 0 || parsedChoices.length < 2 || stem.length < 5) return null;
  if (parsedChoices.some((choice) => !choice || choice.length > 220)) return null;
  const truefalse = trueFalsePrompt || trueFalseChoices;

  const excerpt = truncate(lines.join('\n').trim(), 500);
  return {
    number,
    stem,
    choices: parsedChoices,
    answer,
    explanation: explanation || answerText || 'Answer copied from your reviewer.',
    excerpt,
    difficulty: 'medium',
    tags: ['reviewer', ...(truefalse ? ['true/false'] : []), ...(number !== undefined ? [`item ${number}`] : [])],
    truefalse,
  };
}

export function extractReviewerQuestions(input: string | null | undefined): ReviewerQuestion[] {
  const text = String(input ?? '').replace(/\r\n?/g, '\n');
  if (text.trim().length < 20) return [];
  const answerKey = parseAnswerKey(text);
  const lines = text.split('\n');
  const blocks: { number?: number; lines: string[] }[] = [];
  let current: { number?: number; lines: string[] } | null = null;

  for (const line of lines) {
    if (/^\s*(?:answer\s*key|answers?|key)\s*[:\-]?\s*$/i.test(line)) {
      if (current?.lines.length) blocks.push(current);
      current = null;
      continue;
    }
    const start = line.match(QUESTION_START);
    if (start) {
      if (current?.lines.length) blocks.push(current);
      current = { number: Number(start[1]), lines: [start[2]] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current?.lines.length) blocks.push(current);

  const questions: ReviewerQuestion[] = [];
  const seen = new Set<string>();
  for (const block of blocks) {
    const question = parseBlock(block.number, block.lines, answerKey);
    if (!question) continue;
    const key = norm(question.stem);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    questions.push(question);
  }
  return questions;
}

export function shouldUseReviewerQuestions(text: string, questions: ReviewerQuestion[]): boolean {
  if (!questions.length) return false;
  if (questions.length >= 2) return true;
  return REVIEWER_SIGNAL.test(text);
}
