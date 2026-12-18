import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Question } from '../types';

class MemoryStorage {
  private data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

const state = vi.hoisted(() => ({
  rows: [] as unknown[],
  upserts: [] as unknown[],
  deletes: [] as string[],
}));

function client() {
  const builder = {
    select: () => builder,
    eq: () => builder,
    order: async () => ({ data: state.rows, error: null }),
    upsert: async (rows: unknown) => {
      state.upserts.push(rows);
      return { error: null };
    },
    delete: () => builder,
    in: async (_column: string, ids: string[]) => {
      state.deletes.push(...ids);
      return { error: null };
    },
  };
  return { from: () => builder };
}

vi.mock('./supabase', () => ({
  getSupabase: () => null,
  setSessionTokens: async () => null,
  tokenClient: () => client(),
  tokenUserId: () => 'user-a',
}));

function signIn(id: string): void {
  localStorage.setItem(
    'skyprep.skychat.session',
    JSON.stringify({ token: `token-${id}`, user: { id, name: id, email: `${id}@example.com` } })
  );
}

function question(id: string, sourceId?: string): Question {
  return {
    id,
    subjectId: 'subject-1',
    sourceId,
    stem: 'A question?',
    choices: ['A', 'B', 'C', 'D'],
    answer: 0,
    explanation: 'Because.',
    type: 'manual',
    difficulty: 'easy',
    tags: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    origin: 'manual',
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  state.rows = [];
  state.upserts = [];
  state.deletes = [];
});

describe('study deletion tombstones', () => {
  it('keeps deleted source questions out of pulls when the cloud still has them', async () => {
    vi.stubGlobal('localStorage', new MemoryStorage());
    signIn('user-a');
    state.rows = [
      { payload: question('q-1', 'source-1') },
      { payload: question('q-2') },
    ];
    const { pullQuestions, queueSourceDelete } = await import('./studySync');
    queueSourceDelete('source-1', ['q-1']);

    expect((await pullQuestions()).map((item) => item.id)).toEqual(['q-2']);
  });

  it('keeps deleted subjects out of pulls when the cloud still has them', async () => {
    vi.stubGlobal('localStorage', new MemoryStorage());
    signIn('user-a');
    state.rows = [{ payload: { id: 'subject-1' } }, { payload: { id: 'subject-2' } }];
    const { pullSubjects, queueSubjectDelete } = await import('./studySync');
    queueSubjectDelete('subject-1');

    expect((await pullSubjects()).map((subject) => subject.id)).toEqual(['subject-2']);
  });

  it('flushes tombstones and clears the local queue', async () => {
    vi.stubGlobal('localStorage', new MemoryStorage());
    signIn('user-a');
    const { flushStudyDeletes, pendingStudyDeletes, queueQuestionDelete, queueSourceDelete, queueSubjectDelete } =
      await import('./studySync');
    queueSourceDelete('source-1', ['q-1']);
    queueQuestionDelete('q-2');
    queueSubjectDelete('subject-1');

    await flushStudyDeletes();

    expect(state.upserts).toHaveLength(1);
    expect(state.deletes).toEqual(expect.arrayContaining(['source-1', 'q-1', 'q-2', 'subject-1']));
    expect(pendingStudyDeletes()).toEqual({ sourceIds: [], questionIds: [], subjectIds: [] });
  });
});
