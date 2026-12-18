import { describe, expect, it } from 'vitest';
import { createSeedState } from './seed';
import { migrateState, reducer } from './store';
import type { AppState, Subject, VideoItem } from '../types';

describe('study deletion sync', () => {
  it('removes a source and all of its questions when a deletion arrives', () => {
    const state = createSeedState();
    const source = state.sources.find((item) => state.questions.some((question) => question.sourceId === item.id));
    expect(source).toBeTruthy();
    if (!source) return;

    const linked = state.questions.filter((question) => question.sourceId === source.id);
    expect(linked.length).toBeGreaterThan(0);
    const tracked = linked[0];
    const withProgress = {
      ...state,
      progress: {
        [tracked.id]: {
          seen: 1,
          correct: 1,
          streak: 1,
          level: 1,
          lastResult: 'correct' as const,
          lastSeen: '2026-01-01T00:00:00.000Z',
          dueAt: null,
        },
      },
      bookmarks: [tracked.id],
    };

    const next = reducer(withProgress, { type: 'study/deletions', sourceIds: [source.id], questionIds: [] });

    expect(next.sources.some((item) => item.id === source.id)).toBe(false);
    expect(next.questions.some((question) => question.sourceId === source.id)).toBe(false);
    expect(next.progress[tracked.id]).toBeUndefined();
    expect(next.bookmarks).not.toContain(tracked.id);
  });

  it('removes a subject and its material when a subject deletion arrives', () => {
    const state = createSeedState();
    const subject = state.subjects[0];
    const linked = state.questions.filter((question) => question.subjectId === subject.id);
    expect(linked.length).toBeGreaterThan(0);

    const next = reducer(state, {
      type: 'study/deletions',
      sourceIds: [],
      questionIds: [],
      subjectIds: [subject.id],
    });

    expect(next.subjects.some((item) => item.id === subject.id)).toBe(false);
    expect(next.questions.some((question) => question.subjectId === subject.id)).toBe(false);
    expect(next.sources.some((source) => source.subjectId === subject.id)).toBe(false);
  });

  it('removes individually deleted questions and their progress', () => {
    const state = createSeedState();
    const question = state.questions[0];
    expect(question).toBeTruthy();
    if (!question) return;

    const next = reducer(state, { type: 'study/deletions', sourceIds: [], questionIds: [question.id] });

    expect(next.questions.some((item) => item.id === question.id)).toBe(false);
    expect(next.progress[question.id]).toBeUndefined();
  });
});


describe('subject selection', () => {
  it('keeps only the subjects chosen at onboarding', () => {
    const seed = createSeedState();
    const kept = seed.subjects[0];
    const next = reducer(seed, {
      type: 'onboarding/complete',
      subjects: [],
      keepIds: [kept.id],
      profile: { name: 'Test', examName: 'Board exam', examDate: null, dailyGoal: 20 },
    });

    expect(next.subjects.map((subject) => subject.id)).toEqual([kept.id]);
  });

  it('does not add board subjects to an already onboarded library', () => {
    const seed = createSeedState();
    const keepIds = new Set(['sub_hrm', 'sub_labor', 'sub_ob']);
    const oldState: AppState = {
      ...seed,
      version: 3,
      profile: { ...seed.profile, onboarded: true },
      subjects: seed.subjects.filter((subject) => keepIds.has(subject.id)),
      sources: seed.sources.filter((source) => keepIds.has(source.subjectId)),
      questions: seed.questions.filter((question) => keepIds.has(question.subjectId)),
    };

    const migrated = migrateState(oldState);

    expect(migrated.subjects.map((subject) => subject.id).sort()).toEqual([...keepIds].sort());
    expect(migrated.subjects.some((subject) => subject.name === 'Theories of Personality')).toBe(false);
  });

  it('pauses empty starter subjects added by an older migration', () => {
    const seed = createSeedState();
    const extra: Subject = {
      ...seed.subjects[0],
      id: 'sub_extra',
      name: 'General Psychology',
      active: true,
    };
    const oldState: AppState = {
      ...seed,
      version: 7,
      profile: { ...seed.profile, onboarded: true },
      subjects: [...seed.subjects, extra],
    };

    const migrated = migrateState(oldState);

    expect(migrated.subjects.find((subject) => subject.id === 'sub_extra')?.active).toBe(false);
  });
});

describe('video library', () => {
  const video: VideoItem = {
    id: 'vid_test',
    subjectId: 'sub_personality',
    videoId: 'dQw4w9WgXcQ',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    title: 'Test review',
    channel: 'Reviewer',
    thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    createdAt: '2026-01-01T00:00:00.000Z',
    watchCount: 0,
  };

  it('adds, updates, and removes a saved video', () => {
    const added = reducer(createSeedState(), { type: 'video/add', video });
    expect(added.videos).toHaveLength(1);
    const updated = reducer(added, {
      type: 'video/update',
      id: video.id,
      patch: { favorite: true, watchCount: 1 },
    });
    expect(updated.videos[0]).toMatchObject({ favorite: true, watchCount: 1 });
    const removed = reducer(updated, { type: 'video/delete', id: video.id });
    expect(removed.videos).toHaveLength(0);
  });

  it('removes videos when their subject is deleted', () => {
    const added = reducer(createSeedState(), { type: 'video/add', video });
    const removed = reducer(added, { type: 'subject/delete', id: video.subjectId });
    expect(removed.videos.some((item) => item.id === video.id)).toBe(false);
  });
});
