import { describe, expect, it } from 'vitest';
import type { AiConversation, AiDevotion, AppState } from '../types';
import { SUPABASE_READY } from '../lib/supabase';
import { createSeedState } from './seed';
import { migrateState, reducer } from './store';

const conversation: AiConversation = {
  id: 'ai-test',
  title: 'Explain the id, ego, and superego',
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:01:00.000Z',
  messages: [
    { role: 'user', content: 'Explain the id, ego, and superego.' },
    { role: 'assistant', content: 'The id follows the pleasure principle…' },
  ],
};

describe('AI conversation history', () => {
  it('saves and selects a recent conversation', () => {
    const state = createSeedState();
    const next = reducer(state, { type: 'ai/conversation/save', conversation });
    expect(next.aiConversations).toHaveLength(1);
    expect(next.activeAiConversationId).toBe(conversation.id);
    expect(next.aiConversations[0].messages).toHaveLength(2);
  });

  it('updates an existing conversation instead of duplicating it', () => {
    const state = reducer(createSeedState(), { type: 'ai/conversation/save', conversation });
    const updated = {
      ...conversation,
      updatedAt: '2026-01-01T10:05:00.000Z',
      messages: [...conversation.messages, { role: 'assistant' as const, content: 'A memory hook…' }],
    };
    const next = reducer(state, { type: 'ai/conversation/save', conversation: updated });
    expect(next.aiConversations).toHaveLength(1);
    expect(next.aiConversations[0].messages).toHaveLength(3);
  });

  it('merges a newer cloud conversation and ignores an older copy', () => {
    const state = reducer(createSeedState(), { type: 'ai/conversation/save', conversation });
    const newer = {
      ...conversation,
      updatedAt: '2026-01-02T10:00:00.000Z',
      messages: [...conversation.messages, { role: 'assistant' as const, content: 'Cloud reply' }],
    };
    const merged = reducer(state, { type: 'ai/conversations/merge', conversations: [newer] });
    expect(merged.aiConversations[0].messages).toHaveLength(3);
    expect(merged.aiConversations[0].messages[2].content).toBe('Cloud reply');

    const stale = { ...conversation, title: 'Stale title', updatedAt: '2025-12-31T10:00:00.000Z' };
    const kept = reducer(merged, { type: 'ai/conversations/merge', conversations: [stale] });
    expect(kept.aiConversations[0].title).toBe(conversation.title);
  });

  it('deletes the active conversation and selects the next one', () => {
    const first = reducer(createSeedState(), { type: 'ai/conversation/save', conversation });
    const second = reducer(first, {
      type: 'ai/conversation/save',
      conversation: { ...conversation, id: 'ai-second', title: 'Study plan', updatedAt: '2026-01-02T10:00:00.000Z' },
    });
    const next = reducer(second, { type: 'ai/conversation/delete', id: 'ai-second' });
    expect(next.aiConversations.map((item) => item.id)).toEqual(['ai-test']);
    expect(next.activeAiConversationId).toBe('ai-test');
  });

  it('stores AI-prepared devotions by date', () => {
    const devotion: AiDevotion = {
      date: '2026-12-08',
      verseRef: 'Philippians 4:13',
      verseText: 'I can do all things through Christ which strengtheneth me.',
      title: 'Strength for today',
      lesson: 'Christ supplies strength.',
      learn: 'Paul writes from experience.',
      reflect: 'Where do you need strength?',
      pray: 'Father, strengthen me. Amen.',
      apply: 'Begin the avoided task.',
      study: 'Study the hardest subject first.',
      createdAt: '2026-12-08T08:00:00.000Z',
    };
    const next = reducer(createSeedState(), { type: 'devotion/plan', devotions: [devotion] });
    expect(next.aiDevotions['2026-12-08'].title).toBe('Strength for today');
  });

  it('adds application starter items to an older bank', () => {
    const seed = createSeedState();
    const oldState: AppState = {
      ...seed,
      version: 2,
      questions: seed.questions.filter((question) => question.type !== 'application'),
    };
    const migrated = migrateState(oldState);
    expect(migrated.version).toBe(7);
    expect(migrated.questions.filter((question) => question.type === 'application').length).toBeGreaterThan(0);
  });

  it('switches keyless Gemini settings to the built-in SkyPrep AI', () => {
    const seed = createSeedState();
    const migrated = migrateState({
      ...seed,
      version: 5,
      settings: { ...seed.settings, aiProvider: 'gemini', aiApiKey: '', aiConnected: false },
    });
    expect(migrated.settings.aiProvider).toBe('skyprep');
    expect(migrated.settings.aiConnected).toBe(SUPABASE_READY);
  });

  it('migrates older settings without a background theme', () => {
    const seed = createSeedState();
    const settings = { ...seed.settings };
    delete (settings as Partial<typeof settings>).background;
    const migrated = migrateState({ ...seed, settings: settings as typeof seed.settings });
    expect(migrated.settings.background).toBe('clouds');
  });

  it('migrates old saved states without conversation fields', () => {
    const raw = { ...createSeedState() } as Partial<AppState>;
    delete raw.aiConversations;
    delete raw.activeAiConversationId;
    const migrated = migrateState(raw as AppState);
    expect(migrated.aiConversations).toEqual([]);
    expect(migrated.activeAiConversationId).toBeNull();
  });
});
