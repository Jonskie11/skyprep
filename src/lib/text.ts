import { flowText } from './utils';

const ABBREVIATIONS = [
  'Mr', 'Mrs', 'Ms', 'Dr', 'Prof', 'Sr', 'Jr', 'St', 'Mt', 'vs', 'etc', 'e.g', 'i.e',
  'Fig', 'fig', 'No', 'no', 'Vol', 'vol', 'pp', 'p', 'Ph.D', 'Inc', 'Ltd', 'Co', 'approx',
  'cf', 'al', 'ed', 'eds', 'Jan', 'Feb', 'Mar', 'Apr', 'Jun', 'Jul', 'Aug', 'Sep', 'Sept',
  'Oct', 'Nov', 'Dec', 'U.S', 'U.K', 'a.m', 'p.m',
];

const PROTECT = '\u0001';

export function splitSentences(input: string | null | undefined): string[] {
  let text = flowText(input);

  // protect decimals and abbreviations so their periods are not sentence breaks
  text = text.replace(/(\d)\.(\d)/g, `$1${PROTECT}$2`);
  for (const abbr of ABBREVIATIONS) {
    const escaped = abbr.replace(/\./g, '\\.');
    text = text.replace(new RegExp(`\\b${escaped}\\.`, 'g'), `${abbr}${PROTECT}`);
  }
  // protect single-letter initials: "J. K. Rowling"
  text = text.replace(/\b([A-Z])\.(?=\s*[A-Z])/g, `$1${PROTECT}`);

  const parts = text
    .split(/\n+|(?<=[.!?])\s+(?=[“"'(\[]?[A-Z0-9])/)
    .map((s) => s.replace(new RegExp(PROTECT, 'g'), '.').trim())
    .filter((s) => s.length > 0);

  return parts;
}

const STOP_WORDS = new Set(
  `the a an and or but if then than that this these those there here it its it's they them their he she his her him we us our you your i me my mine of in on at to for from with without by as is are was were be been being do does did done have has had having can could should would may might must will shall not no nor so such very more most much many few some any all each every both either neither other another own same too also just only own about above after again against before below between into through during under over out up down off why how what when where who whom which whose while because although though since until unless upon within among per via etc vs eg ie`
    .split(/\s+/)
);

export function isStopWord(word: string): boolean {
  return STOP_WORDS.has(word.toLowerCase().replace(/[^a-z0-9'’-]/g, ''));
}

export interface TermCandidate {
  term: string;
  priority: number;
}

const ARTICLE_RE = /^(the|a|an)\s+/i;

export function cleanTerm(raw: string | null | undefined): string {
  return String(raw ?? '')
    .replace(/^[\s"'“”‘’(\[]+/, '')
    .replace(/[\s"'“”‘’)\],;:.!?]+$/, '')
    .replace(ARTICLE_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function looksLikeProperNoun(term: string): boolean {
  return /^[A-Z0-9]/.test(term);
}

/** Extract candidate key terms from a single sentence. */
export function extractTermCandidates(sentence: string): TermCandidate[] {
  const out: TermCandidate[] = [];
  const seen = new Set<string>();
  const push = (raw: string, priority: number) => {
    const term = cleanTerm(raw);
    if (!term || term.length < 2 || term.length > 60) return;
    if (isStopWord(term)) return;
    if (/^\d+$/.test(term)) return;
    if (term.split(/\s+/).length > 6) return;
    const key = term.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ term, priority });
  };

  // quoted phrases
  for (const m of sentence.matchAll(/[“"]([^”"]{2,60})[”"]/g)) push(m[1], 0);
  // acronym definitions, e.g. "World Health Organization (WHO)"
  for (const m of sentence.matchAll(/\b([A-Z][A-Za-z0-9'’\-]+(?:\s+[A-Za-z0-9'’\-]+){1,7})\s*\(([A-Z]{2,6})\)/g)) {
    push(m[2], 1);
    push(m[1], 2);
  }
  // acronym-first, e.g. "WHO (World Health Organization)"
  for (const m of sentence.matchAll(/\b([A-Z]{2,6})\s*\(([^)]{3,80})\)/g)) {
    push(m[1], 1);
    push(m[2], 2);
  }
  // years
  for (const m of sentence.matchAll(/\b(1[0-9]{3}|20[0-2][0-9])\b/g)) push(m[1], 2);
  // numbers with units
  for (const m of sentence.matchAll(
    /\b\d+(?:\.\d+)?\s?(?:%|kg|mg|km|cm|mm|mL|ml|L|g|m|°C|°F|years?|months?|weeks?|days?|hours?|minutes?|seconds?)(?![A-Za-z])/g
  )) {
    push(m[0], 3);
  }
  // capitalized sequences
  const capRe =
    /\b([A-Z][a-zA-Z'’\-]+(?:\s+(?:of|the|and|de|la|van|von|for|in)\s+[A-Z][a-zA-Z'’\-]+|\s+[A-Z][a-zA-Z'’\-]+){0,3})\b/g;
  let match: RegExpExecArray | null;
  while ((match = capRe.exec(sentence)) !== null) {
    const index = match.index;
    const isSentenceStart = index === 0;
    const words = match[1].split(/\s+/);
    if (isSentenceStart && words.length === 1) continue;
    if (isSentenceStart && ARTICLE_RE.test(match[1])) continue;
    push(match[1], isSentenceStart ? 5 : 4);
  }
  // long lowercase words (technical terms) — lowest priority
  for (const m of sentence.matchAll(/\b[a-z][a-z-]{6,}\b/g)) {
    if (!isStopWord(m[0])) push(m[0], 7);
  }

  return out.sort((a, b) => a.priority - b.priority);
}

export interface DefinitionHit {
  term: string;
  definition: string;
  sentence: string;
}

const PRONOUN_SUBJECT = /^(it|this|that|these|those|they|he|she|we|there|which|who|what|one|such)\b/i;

export function extractDefinitions(sentence: string): DefinitionHit | null {
  const patterns = [
    /^(.{3,80}?)\s+(?:is|are|was|were)\s+(?:defined as|known as|called|the process of|the study of|the science of)\s+(.{12,200})$/i,
    /^(.{3,80}?)\s+(?:is|are|was|were)\s+(.{12,200})$/i,
    /^(.{3,80}?)\s+(?:refers to|means|describes|is described as)\s+(.{12,200})$/i,
  ];
  for (const re of patterns) {
    const m = sentence.match(re);
    if (!m) continue;
    const term = cleanTerm(m[1]);
    const definition = m[2].replace(/^(?:a|an|the)\s+/i, (s) => s).trim();
    if (!term || PRONOUN_SUBJECT.test(term)) continue;
    if (term.split(/\s+/).length > 6) continue;
    if (isStopWord(term)) continue;
    if (/^(not|never|no)\b/i.test(definition)) continue;
    if (definition.length < 12) continue;
    return { term, definition: trimDefinition(definition), sentence };
  }
  return null;
}

export function trimDefinition(definition: string): string {
  let d = definition.trim().replace(/[;,]\s*$/, '');
  if (d.length > 150) {
    const cut = d.slice(0, 150);
    const lastClause = Math.max(cut.lastIndexOf(', '), cut.lastIndexOf('; '));
    d = lastClause > 80 ? cut.slice(0, lastClause) : cut.slice(0, cut.lastIndexOf(' '));
  }
  return d.replace(/[.;,]+$/, '') + (definition.length > 150 ? '…' : '');
}

export interface AuthorHit {
  author: string;
  work: string;
  sentence: string;
}

const BAD_AUTHOR = new Set([
  'he', 'she', 'they', 'it', 'this', 'that', 'these', 'those', 'the', 'a', 'an', 'we',
  'i', 'you', 'his', 'her', 'their', 'there', 'which', 'who', 'what', 'one', 'people',
]);

function cleanWork(raw: string): string {
  let work = raw.trim();
  if (work.length > 34) {
    work = work.replace(
      /\s+and\s+(?:proposed|argued|developed|introduced|created|founded|believed|suggested|defined|described|emphasized|stated|held)\b.*$/i,
      ''
    );
  }
  return work.slice(0, 70).replace(/[\s,;:]+$/, '');
}

function cleanAuthor(raw: string): string {
  return cleanTerm(raw).replace(/\s+(?:in|at|from|during|on|for)$/i, '').trim();
}

export function extractAuthors(sentence: string): AuthorHit | null {
  const wrote = sentence.match(
    /\b([A-Z][a-zA-Z'’.\-]+(?:\s+[A-Z][a-zA-Z'’.\-]+){0,3})\s+(?:wrote|authored|penned|published|proposed|developed|introduced|formulated|coined|founded|created)\s+((?:the\s+)?[A-Za-z“"][^.;,]{2,70})/
  );
  if (wrote) {
    const author = cleanAuthor(wrote[1]);
    const work = cleanWork(cleanTerm(wrote[2]));
    if (author && !BAD_AUTHOR.has(author.toLowerCase()) && work.length >= 3) {
      return { author, work, sentence };
    }
  }
  const by = sentence.match(
    /\b((?:the\s+)?[A-Z“"][^.;]{2,90}?)\s+(?:was|is|were|are)\s+(?:written|authored|published|composed|painted|created|developed|proposed|introduced)\s+by\s+([A-Z][a-zA-Z'’.\-]+(?:\s+[A-Z][a-zA-Z'’.\-]+){0,3})/
  );
  if (by) {
    const work = cleanTerm(by[1]);
    const author = cleanAuthor(by[2]);
    if (author && !BAD_AUTHOR.has(author.toLowerCase()) && work.length >= 3) {
      return { author, work, sentence };
    }
  }
  return null;
}

export interface AcronymHit {
  acronym: string;
  full: string;
  sentence: string;
}

export function extractAcronym(sentence: string): AcronymHit | null {
  const fullFirst = sentence.match(/\b([A-Z][A-Za-z0-9'’\-]+(?:\s+[A-Za-z0-9'’\-]+){1,7})\s*\(([A-Z]{2,6})\)/);
  if (fullFirst) {
    const full = cleanTerm(fullFirst[1]);
    const acronym = fullFirst[2];
    if (full.length > acronym.length) return { acronym, full, sentence };
  }
  const acronymFirst = sentence.match(/\b([A-Z]{2,6})\s*\(([^)]{3,90})\)/);
  if (acronymFirst) {
    const full = cleanTerm(acronymFirst[2]);
    if (full.length > acronymFirst[1].length) {
      return { acronym: acronymFirst[1], full, sentence };
    }
  }
  return null;
}

export function findPage(pages: string[] | undefined, excerpt: string): number | undefined {
  if (!pages?.length) return undefined;
  const needle = excerpt.slice(0, 60).toLowerCase();
  const idx = pages.findIndex((p) => p.toLowerCase().includes(needle));
  return idx >= 0 ? idx + 1 : undefined;
}

export function wordCount(text: string): number {
  return (text.match(/\b[\w’'-]+\b/g) ?? []).length;
}

/** Rough Flesch-like readability used only to tag difficulty. */
export function complexityScore(sentence: string): number {
  const words = sentence.split(/\s+/).filter(Boolean).length;
  const longWords = (sentence.match(/\b[a-zA-Z]{8,}\b/g) ?? []).length;
  return words + longWords * 1.5;
}
