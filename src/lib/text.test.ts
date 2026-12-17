import { describe, expect, it } from 'vitest';
import {
  cleanTerm,
  extractAcronym,
  extractAuthors,
  extractDefinitions,
  extractTermCandidates,
  findPage,
  splitSentences,
} from './text';
import { flowText, tidyNotes } from './utils';

describe('splitSentences', () => {
  it('keeps abbreviations, initials, and decimals inside one sentence', () => {
    const out = splitSentences(
      'Dr. Reyes measured 3.14 radians. She recorded the result. J. K. Rowling wrote a book.'
    );
    expect(out).toHaveLength(3);
    expect(out[0]).toContain('3.14');
    expect(out[2]).toContain('J. K. Rowling');
  });

  it('does not split on e.g. or i.e.', () => {
    const out = splitSentences('Use the DSM, e.g. the latest edition, carefully. Then answer the item.');
    expect(out).toHaveLength(2);
  });

  it('handles missing input without throwing', () => {
    expect(splitSentences(undefined)).toEqual([]);
    expect(splitSentences(null)).toEqual([]);
  });

  it('keeps a heading separate from the paragraph below it', () => {
    expect(splitSentences('Psychology reviewer\nIvan Pavlov studied conditioning.')).toEqual([
      'Psychology reviewer',
      'Ivan Pavlov studied conditioning.',
    ]);
  });
});

describe('extractTermCandidates', () => {
  it('handles numbers with units without throwing', () => {
    const out = extractTermCandidates('The program lasted 6 months and improved retention by 25%.');
    expect(out.some((c) => c.term.includes('6 months'))).toBe(true);
    expect(out.some((c) => c.term.includes('25%'))).toBe(true);
  });

  it('cleans missing terms safely', () => {
    expect(cleanTerm(undefined)).toBe('');
    expect(cleanTerm(null)).toBe('');
  });
});

describe('extractDefinitions', () => {
  it('finds a subject-definition pair', () => {
    const hit = extractDefinitions(
      'Photosynthesis is the process by which green plants convert light energy into chemical energy.'
    );
    expect(hit?.term).toBe('Photosynthesis');
    expect(hit?.definition).toContain('process');
  });

  it('ignores pronoun subjects', () => {
    expect(extractDefinitions('It is the process of converting light into energy.')).toBeNull();
  });

  it('strips leading articles from the term', () => {
    const hit = extractDefinitions(
      'The mitochondria is the organelle that produces energy through cellular respiration.'
    );
    expect(hit?.term).toBe('mitochondria');
  });
});

describe('extractAuthors', () => {
  it('captures a theorist and a concept', () => {
    const hit = extractAuthors('Carl Jung introduced the concept of the collective unconscious.');
    expect(hit?.author).toBe('Carl Jung');
    expect(hit?.work.toLowerCase()).toContain('collective unconscious');
  });

  it('captures a work credited by phrase', () => {
    const hit = extractAuthors('The Great Gatsby was written by F. Scott Fitzgerald.');
    expect(hit?.author).toContain('Fitzgerald');
    expect(hit?.work).toContain('Great Gatsby');
  });
});

describe('extractAcronym', () => {
  it('reads full name followed by acronym', () => {
    const hit = extractAcronym('The World Health Organization (WHO) coordinates public health.');
    expect(hit?.acronym).toBe('WHO');
    expect(hit?.full).toBe('World Health Organization');
  });
});

describe('term helpers', () => {
  it('cleans surrounding punctuation and articles', () => {
    expect(cleanTerm('“The Great Gatsby”')).toBe('Great Gatsby');
  });

  it('prioritises quoted and acronym terms', () => {
    const terms = extractTermCandidates('The “id” operates on the pleasure principle.');
    expect(terms.some((t) => t.term === 'id')).toBe(true);
  });

  it('finds the page containing an excerpt', () => {
    expect(findPage(['first page text', 'the exact excerpt is here'], 'the exact excerpt is here')).toBe(2);
  });
});

describe('tidyNotes', () => {
  it('repairs hyphenation while keeping the original line spacing', () => {
    expect(tidyNotes('A concept that is\nimportant.\n\n\nNext para-\ngraph')).toBe(
      'A concept that is\nimportant.\n\nNext paragraph'
    );
  });

  it('does not interleave columns separated by tabs', () => {
    expect(tidyNotes('Left column\tRight column\nNext left\tNext right')).toBe(
      'Left column\tRight column\nNext left\tNext right'
    );
  });
});

describe('flowText', () => {
  it('joins wrapped lines for question generation without merging tab-separated columns', () => {
    expect(flowText('A concept that is\nimportant.\n\nNext para-\ngraph')).toBe(
      'A concept that is important.\n\nNext paragraph'
    );
    expect(flowText('Left column\tRight column\nNext left\tNext right')).toBe(
      'Left column\nRight column\nNext left\nNext right'
    );
  });
});
