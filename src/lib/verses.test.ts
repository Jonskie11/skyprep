import { describe, expect, it } from 'vitest';
import { CEBUANO_VERSES, PEP_TALKS, VERSES, devotionFor, pepTalkOfDay, verseOfDay } from './verses';

describe('daily content', () => {
  it('has a substantial verse collection', () => {
    expect(VERSES.length).toBeGreaterThanOrEqual(30);
    for (const verse of VERSES) {
      expect(verse.ref.length).toBeGreaterThan(2);
      expect(verse.text.length).toBeGreaterThan(10);
      expect(verse.message.length).toBeGreaterThan(20);
    }
  });

  it('returns the same verse for the same day', () => {
    const date = new Date(2026, 2, 14);
    const a = verseOfDay(date);
    const b = verseOfDay(date);
    expect(a.index).toBe(b.index);
    expect(a.verse.ref).toBe(b.verse.ref);
    expect(a.index).toBeGreaterThanOrEqual(0);
    expect(a.index).toBeLessThan(VERSES.length);
  });

  it('rotates the verse across days', () => {
    const first = verseOfDay(new Date(2026, 2, 14)).index;
    const second = verseOfDay(new Date(2026, 2, 15)).index;
    expect(first).not.toBe(second);
  });

  it('gives different signed-in users different daily devotionals', () => {
    const date = new Date(2026, 2, 14);
    const indexes = new Set(
      ['user-alice', 'user-bob', 'user-carol', 'user-dave'].map((seed) => verseOfDay(date, seed).index)
    );
    expect(indexes.size).toBeGreaterThan(1);
    expect(verseOfDay(date, 'user-alice').index).toBe(verseOfDay(date, 'user-alice').index);
  });

  it('provides a daily pep talk', () => {
    expect(PEP_TALKS.length).toBeGreaterThan(5);
    expect(PEP_TALKS).toContain(pepTalkOfDay(new Date(2026, 2, 14)));
  });

  it('has a Cebuano text and a devotional guide for every daily verse', () => {
    for (const [index, verse] of VERSES.entries()) {
      expect(CEBUANO_VERSES[verse.ref]?.length).toBeGreaterThan(10);
      const devotion = devotionFor(verse, index);
      expect(devotion.title.length).toBeGreaterThan(4);
      expect(devotion.reflect.length).toBeGreaterThan(20);
      expect(devotion.pray).toContain(verse.ref);
      expect(devotion.lesson.length).toBeGreaterThan(10);
      expect(devotion.learn.length).toBeGreaterThan(30);
      expect(devotion.gospel?.length).toBeGreaterThan(60);
      expect(devotion.walk?.length).toBeGreaterThan(30);
      expect(devotion.apply.length).toBeGreaterThan(40);
      expect(devotion.study).toContain(verse.ref);
    }
  });
});
