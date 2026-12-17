import type { Difficulty, GeneratedQuestion, QuestionType } from '../types';
import {
  cleanTerm,
  complexityScore,
  extractAcronym,
  extractAuthors,
  extractDefinitions,
  extractTermCandidates,
  findPage,
  splitSentences,
  type AcronymHit,
  type AuthorHit,
  type DefinitionHit,
} from './text';
import { hashString, mulberry32, randomizeChoices, shuffle, truncate } from './utils';
import { extractReviewerQuestions, shouldUseReviewerQuestions } from './reviewer';

export interface GenerateInput {
  text: string;
  source: {
    id: string;
    title: string;
    author?: string;
    pages?: string[];
  };
  /** Extra text from the same subject, used only to build plausible distractors. */
  corpus?: string;
  maxQuestions?: number;
  seed?: number;
}

const TYPE_ORDER: QuestionType[] = ['definition', 'author', 'acronym', 'date', 'truefalse', 'cloze'];

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

function buildChoices(
  correct: string,
  pool: readonly string[],
  rand: () => number
): { choices: string[]; answer: number } | null {
  const correctKey = norm(correct);
  const seen = new Set([correctKey]);
  const picked: string[] = [];
  for (const candidate of shuffle(pool, rand)) {
    const key = norm(candidate);
    if (!key || key.length < 2) continue;
    if (seen.has(key)) continue;
    if (key.includes(correctKey) || correctKey.includes(key)) continue;
    if (candidate.length > 170) continue;
    seen.add(key);
    picked.push(candidate);
    if (picked.length === 3) break;
  }
  if (picked.length < 3) return null;
  const choices = shuffle([correct, ...picked], rand);
  return { choices, answer: choices.indexOf(correct) };
}

function difficultyFor(sentence: string, answer: string, type: QuestionType): Difficulty {
  const score =
    complexityScore(sentence) +
    answer.length / 8 +
    (type === 'date' ? 5 : 0) +
    (type === 'acronym' ? 2 : 0);
  if (score >= 46) return 'hard';
  if (score >= 30) return 'medium';
  return 'easy';
}

function collectPools(text: string, corpus: string) {
  const sourceSentences = splitSentences(text);
  const corpusSentences = splitSentences(`${text} ${corpus}`);
  const definitions: DefinitionHit[] = [];
  const authors: AuthorHit[] = [];
  const acronyms: AcronymHit[] = [];
  const terms: string[] = [];
  const years: string[] = [];
  const seenDef = new Set<string>();
  const seenAuthor = new Set<string>();
  const seenAcro = new Set<string>();
  const seenTerm = new Set<string>();

  for (const sentence of corpusSentences) {
    const def = extractDefinitions(sentence);
    if (def && !seenDef.has(norm(def.term))) {
      seenDef.add(norm(def.term));
      definitions.push(def);
    }
    const author = extractAuthors(sentence);
    if (author && !seenAuthor.has(norm(author.work))) {
      seenAuthor.add(norm(author.work));
      authors.push(author);
    }
    const acro = extractAcronym(sentence);
    if (acro && !seenAcro.has(norm(acro.acronym))) {
      seenAcro.add(norm(acro.acronym));
      acronyms.push(acro);
    }
    for (const c of extractTermCandidates(sentence)) {
      const key = norm(c.term);
      if (key.length < 3 || seenTerm.has(key)) continue;
      seenTerm.add(key);
      terms.push(c.term);
    }
    for (const m of sentence.matchAll(/\b(1[0-9]{3}|20[0-2][0-9])\b/g)) {
      if (!years.includes(m[1])) years.push(m[1]);
    }
  }

  const frequency = new Map<string, number>();
  for (const token of corpusSentences.join(' ').toLowerCase().match(/[a-z][a-z-]{3,}/g) ?? []) {
    frequency.set(token, (frequency.get(token) ?? 0) + 1);
  }

  return { sourceSentences, definitions, authors, acronyms, terms, years, frequency };
}

function pickCloze(
  sentence: string,
  frequency: Map<string, number>,
  rand: () => number
): { term: string; blanked: string } | null {
  if (sentence.length < 45 || sentence.length > 320) return null;
  const candidates = extractTermCandidates(sentence).filter((c) => {
    const term = c.term;
    if (term.length < 3 || term.length > 48) return false;
    if (/^\d+$/.test(term)) return false;
    if (term.split(/\s+/).length > 4) return false;
    if (/^(the|a|an)\s/i.test(term)) return false;
    const first = sentence.toLowerCase().indexOf(term.toLowerCase());
    if (first <= 0 && !/^[A-Z]/.test(term)) return false;
    const occurrences = sentence.toLowerCase().split(term.toLowerCase()).length - 1;
    return occurrences === 1;
  });
  if (!candidates.length) return null;

  const scored = candidates.map((c) => {
    const freq = frequency.get(c.term.toLowerCase()) ?? 1;
    const atStart = sentence.toLowerCase().startsWith(c.term.toLowerCase());
    return {
      term: c.term,
      score: c.priority - (freq >= 2 ? 1.2 : 0) - (atStart ? 1 : 0) + (c.term.includes(' ') ? -0.5 : 0),
    };
  });
  scored.sort((a, b) => a.score - b.score);
  const shortlist = scored.slice(0, 4);
  const chosen = shortlist[Math.floor(rand() * shortlist.length)];
  if (!chosen) return null;
  const index = sentence.toLowerCase().indexOf(chosen.term.toLowerCase());
  if (index < 0) return null;
  const blanked =
    sentence.slice(0, index) + '_____' + sentence.slice(index + chosen.term.length);
  return { term: chosen.term, blanked };
}

function makeExplanation(lead: string, sentence: string, sourceTitle: string | undefined): string {
  return `${lead} From “${sourceTitle || 'this source'}”: “${truncate(sentence, 320)}”`;
}

export function generateQuestions(input: GenerateInput): GeneratedQuestion[] {
  const maxQuestions = input.maxQuestions ?? 30;
  const rawText = typeof input.text === 'string' ? input.text : '';
  const seed = input.seed ?? hashString(rawText.slice(0, 4000) + input.source.id);
  const rand = mulberry32(seed);
  const text = rawText.slice(0, 500_000);
  const reviewer = extractReviewerQuestions(text);
  if (shouldUseReviewerQuestions(text, reviewer)) {
    return reviewer.slice(0, maxQuestions).map((q) => {
      const randomized = randomizeChoices(q.choices, q.answer, rand);
      return {
        type: (q.truefalse ? 'truefalse' : 'imported') as QuestionType,
        stem: q.stem,
        choices: randomized.choices,
        answer: randomized.answer,
        explanation: q.explanation ?? 'Answer copied from your reviewer.',
        excerpt: q.excerpt,
        page: findPage(input.source.pages, q.excerpt),
        difficulty: q.difficulty,
        tags: q.tags,
        author: input.source.author,
      };
    });
  }
  const pools = collectPools(text, (input.corpus ?? '').slice(0, 500_000));
  const sourceSentences = pools.sourceSentences;
  const usedTerms = new Set<string>();
  const usedStems = new Set<string>();
  const byType: Record<string, GeneratedQuestion[]> = {
    definition: [],
    author: [],
    acronym: [],
    date: [],
    truefalse: [],
    cloze: [],
  };

  const add = (q: GeneratedQuestion | null) => {
    if (!q) return;
    const stemKey = norm(q.stem);
    if (usedStems.has(stemKey)) return;
    usedStems.add(stemKey);
    byType[q.type]?.push(q);
  };

  // Definitions ------------------------------------------------------------
  for (const sentence of sourceSentences) {
    const def = extractDefinitions(sentence);
    if (!def) continue;
    const key = norm(def.term);
    if (usedTerms.has(key)) continue;
    const distractors = pools.definitions
      .filter((d) => norm(d.term) !== key && !norm(d.definition).includes(key))
      .map((d) => d.definition);
    const built = buildChoices(def.definition, distractors, rand);
    if (!built) continue;
    usedTerms.add(key);
    add({
      type: 'definition',
      stem: `Which of the following best describes “${def.term}”?`,
      choices: built.choices,
      answer: built.answer,
      explanation: makeExplanation(
        `“${def.term}” means ${def.definition}.`,
        sentence,
        input.source.title
      ),
      excerpt: truncate(sentence, 400),
      page: findPage(input.source.pages, sentence),
      difficulty: difficultyFor(sentence, def.definition, 'definition'),
      tags: [def.term],
    });
  }

  // Application / reverse definitions --------------------------------------
  const sourceDefinitions = pools.definitions.filter((d) => sourceSentences.includes(d.sentence));
  const definitionTerms = sourceDefinitions.map((d) => d.term);
  if (sourceDefinitions.length >= 4) {
    for (const def of sourceDefinitions) {
      const key = `reverse:${norm(def.term)}`;
      if (usedTerms.has(key)) continue;
      if (def.definition.toLowerCase().includes(def.term.toLowerCase())) continue;
      const distractors = definitionTerms.filter((term) => norm(term) !== norm(def.term));
      const built = buildChoices(def.term, distractors, rand);
      if (!built) continue;
      usedTerms.add(key);
      add({
        type: 'definition',
        stem: `Which term is best described by this statement? “${truncate(def.definition, 220)}”`,
        choices: built.choices,
        answer: built.answer,
        explanation: makeExplanation(
          `The description points to “${def.term}”.`,
          def.sentence,
          input.source.title
        ),
        excerpt: truncate(def.sentence, 400),
        page: findPage(input.source.pages, def.sentence),
        difficulty: difficultyFor(def.sentence, def.term, 'definition'),
        tags: [def.term, 'application'],
      });
    }
  }

  // True / False ------------------------------------------------------------
  const factSentences = sourceSentences.filter(
    (sentence) =>
      sentence.length >= 45 &&
      sentence.length <= 280 &&
      !sentence.includes('?') &&
      /\b(?:is|are|was|were|refers to|means|describes|includes|contains|requires|produces)\b/i.test(sentence)
  );
  for (const sentence of factSentences) {
    const key = `tf:true:${norm(sentence)}`;
    if (usedTerms.has(key)) continue;
    usedTerms.add(key);
    add({
      type: 'truefalse',
      stem: `True or False: ${sentence}`,
      choices: ['True', 'False'],
      answer: 0,
      explanation: makeExplanation('This statement is true.', sentence, input.source.title),
      excerpt: truncate(sentence, 400),
      page: findPage(input.source.pages, sentence),
      difficulty: difficultyFor(sentence, 'true', 'truefalse'),
      tags: ['true/false', 'fact'],
    });
  }
  if (sourceDefinitions.length >= 2) {
    for (const def of sourceDefinitions) {
      const other = definitionTerms.find((term) => norm(term) !== norm(def.term));
      if (!other) continue;
      const escaped = def.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const falseStatement = def.sentence.replace(new RegExp(escaped, 'i'), other);
      if (falseStatement === def.sentence) continue;
      const key = `tf:false:${norm(def.sentence)}:${norm(other)}`;
      if (usedTerms.has(key)) continue;
      usedTerms.add(key);
      add({
        type: 'truefalse',
        stem: `True or False: ${falseStatement}`,
        choices: ['True', 'False'],
        answer: 1,
        explanation: makeExplanation(
          `This statement is false. ${def.term} ${def.definition}.`,
          def.sentence,
          input.source.title
        ),
        excerpt: truncate(def.sentence, 400),
        page: findPage(input.source.pages, def.sentence),
        difficulty: difficultyFor(def.sentence, other, 'truefalse'),
        tags: ['true/false', 'false'],
      });
    }
  }

  // Authors ----------------------------------------------------------------
  const allAuthors = pools.authors.map((a) => a.author);
  for (const hit of pools.authors) {
    if (!sourceSentences.includes(hit.sentence)) continue;
    const authorPool = allAuthors.filter((a) => norm(a) !== norm(hit.author));
    const built = buildChoices(hit.author, authorPool, rand);
    if (!built) continue;
    const key = `author:${norm(hit.work)}`;
    if (usedTerms.has(key)) continue;
    usedTerms.add(key);
    add({
      type: 'author',
      stem: `Who is associated with “${hit.work}”?`,
      choices: built.choices,
      answer: built.answer,
      explanation: makeExplanation(
        `“${hit.work}” is attributed to ${hit.author}.`,
        hit.sentence,
        input.source.title
      ),
      excerpt: truncate(hit.sentence, 400),
      page: findPage(input.source.pages, hit.sentence),
      difficulty: difficultyFor(hit.sentence, hit.author, 'author'),
      tags: [hit.author],
      author: hit.author,
    });
  }

  // Acronyms ---------------------------------------------------------------
  const acronymPool = pools.acronyms.map((a) => a.full);
  for (const hit of pools.acronyms) {
    if (!sourceSentences.includes(hit.sentence)) continue;
    const distractors = acronymPool.filter((f) => norm(f) !== norm(hit.full));
    const built = buildChoices(hit.full, distractors, rand);
    if (!built) continue;
    const key = `acronym:${norm(hit.acronym)}`;
    if (usedTerms.has(key)) continue;
    usedTerms.add(key);
    add({
      type: 'acronym',
      stem: `What does “${hit.acronym}” stand for?`,
      choices: built.choices,
      answer: built.answer,
      explanation: makeExplanation(
        `${hit.acronym} stands for ${hit.full}.`,
        hit.sentence,
        input.source.title
      ),
      excerpt: truncate(hit.sentence, 400),
      page: findPage(input.source.pages, hit.sentence),
      difficulty: difficultyFor(hit.sentence, hit.full, 'acronym'),
      tags: [hit.acronym],
    });
  }

  // Dates ------------------------------------------------------------------
  const yearPool = pools.years;
  for (const sentence of sourceSentences) {
    if (sentence.length < 45 || sentence.length > 320) continue;
    const yearMatch = sentence.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/);
    if (!yearMatch) continue;
    const year = yearMatch[1];
    const nearby: string[] = [];
    for (let delta = 1; delta <= 14; delta++) {
      nearby.push(String(Number(year) - delta), String(Number(year) + delta));
    }
    const distractors = [...yearPool.filter((y) => y !== year), ...nearby];
    const built = buildChoices(year, distractors, rand);
    if (!built) continue;
    const index = sentence.indexOf(year);
    const blanked = `${sentence.slice(0, index)}_____${sentence.slice(index + year.length)}`;
    const key = `date:${norm(blanked)}`;
    if (usedTerms.has(key)) continue;
    usedTerms.add(key);
    add({
      type: 'date',
      stem: `Complete the statement with the correct year: ${blanked}`,
      choices: built.choices,
      answer: built.answer,
      explanation: makeExplanation(`The correct year is ${year}.`, sentence, input.source.title),
      excerpt: truncate(sentence, 400),
      page: findPage(input.source.pages, sentence),
      difficulty: difficultyFor(sentence, year, 'date'),
      tags: ['dates'],
    });
  }

  // Cloze ------------------------------------------------------------------
  const termPool = pools.terms;
  for (const sentence of sourceSentences) {
    const picked = pickCloze(sentence, pools.frequency, rand);
    if (!picked) continue;
    const key = norm(picked.term);
    if (usedTerms.has(key)) continue;
    const sameShape = termPool.filter((t) => {
      if (norm(t) === key) return false;
      const ratio = t.length / picked.term.length;
      if (ratio < 0.4 || ratio > 2.4) return false;
      if (/^[A-Z]/.test(picked.term) !== /^[A-Z]/.test(t)) return false;
      if (/^\d/.test(t) || /^\d/.test(picked.term)) return false;
      return true;
    });
    const built = buildChoices(picked.term, sameShape.length >= 3 ? sameShape : termPool, rand);
    if (!built) continue;
    usedTerms.add(key);
    add({
      type: 'cloze',
      stem: picked.blanked,
      choices: built.choices,
      answer: built.answer,
      explanation: makeExplanation(
        `The missing term is “${picked.term}”.`,
        sentence,
        input.source.title
      ),
      excerpt: truncate(sentence, 400),
      page: findPage(input.source.pages, sentence),
      difficulty: difficultyFor(sentence, picked.term, 'cloze'),
      tags: [picked.term],
    });
  }

  // Balance across types ---------------------------------------------------
  const perType = Math.max(4, Math.ceil(maxQuestions / TYPE_ORDER.length) + 2);
  const queues = TYPE_ORDER.map((t) => shuffle(byType[t], rand).slice(0, perType));
  const result: GeneratedQuestion[] = [];
  let added = true;
  while (result.length < maxQuestions && added) {
    added = false;
    for (const queue of queues) {
      const next = queue.shift();
      if (next) {
        result.push(next);
        added = true;
        if (result.length >= maxQuestions) break;
      }
    }
  }
  return result;
}

export function mergeGenerated(
  generated: GeneratedQuestion[],
  meta: {
    subjectId: string;
    sourceId: string;
    sourceTitle: string;
    author?: string;
    createdAt: string;
  }
): import('../types').Question[] {
  return generated.map((q, i) => ({
    id: `q_${meta.sourceId}_${i}_${Math.random().toString(36).slice(2, 7)}`,
    subjectId: meta.subjectId,
    sourceId: meta.sourceId,
    author: q.author ?? meta.author,
    topic: q.tags[0],
    type: q.type,
    stem: q.stem,
    choices: q.choices,
    answer: q.answer,
    explanation: q.explanation,
    excerpt: q.excerpt,
    page: q.page,
    difficulty: q.difficulty,
    tags: q.tags,
    createdAt: meta.createdAt,
    origin: 'generated',
  }));
}

export function cleanPastedTerm(term: string): string {
  return cleanTerm(term);
}
