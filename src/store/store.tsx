import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type Dispatch, type ReactNode } from 'react';
import type { AiConversation, AiDevotion, AppState, Attempt, BibleVerseMark, MessengerSettings, PrivateAlert, Profile, Question, Settings, SourceDoc, Subject, VideoItem } from '../types';
import { createSeedState } from './seed';
import { loadState, saveState } from './db';
import { applyResult } from '../lib/srs';
import { randomizeChoices, todayKey } from '../lib/utils';
import {
  GEMINI_MODELS,
  defaultModelForProvider,
  mergeGeminiModels,
  providerInfo,
  providerModels,
} from '../lib/ai';
import { flushPendingAttempts, queueUnsyncedAttempts, type SyncStatus } from '../lib/sync';
import {
  flushStudyDeletes,
  maybeMigrateFilesToR2,
  pullAiConversations,
  pullQuestions,
  pullStudyDeletions,
  pullSubjects,
  pushAiConversations,
  pushQuestions,
  pushSubjects,
} from '../lib/studySync';
import { loadSession } from '../lib/skychat';
import { SUPABASE_READY } from '../lib/supabase';

export type Action =
  | { type: 'hydrate'; state: AppState }
  | { type: 'profile'; patch: Partial<Profile> }
  | { type: 'settings'; patch: Partial<Settings> }
  | { type: 'messenger/alerts'; alerts: PrivateAlert[] }
  | { type: 'messenger/read'; id?: string }
  | { type: 'messenger/delete'; id: string }
  | { type: 'subject/add'; subject: Subject }
  | { type: 'subject/update'; id: string; patch: Partial<Subject> }
  | { type: 'subject/delete'; id: string }
  | { type: 'subject/toggle'; id: string }
  | { type: 'source/add'; source: SourceDoc; questions: Question[] }
  | { type: 'source/update'; id: string; patch: Partial<SourceDoc> }
  | { type: 'source/delete'; id: string }
  | { type: 'questions/add'; questions: Question[] }
  | { type: 'video/add'; video: VideoItem }
  | { type: 'video/update'; id: string; patch: Partial<VideoItem> }
  | { type: 'video/delete'; id: string }
  | { type: 'study/merge'; subjects: Subject[]; questions: Question[] }
  | { type: 'study/deletions'; sourceIds: string[]; questionIds: string[]; subjectIds?: string[] }
  | { type: 'question/update'; id: string; patch: Partial<Question> }
  | { type: 'question/delete'; id: string }
  | { type: 'bookmark/toggle'; id: string }
  | { type: 'attempt/record'; attempt: Attempt }
  | { type: 'verse/favorite'; index: number }
  | { type: 'verse/note'; index: number; note: string }
  | { type: 'bible/mark'; ref: string; patch: Partial<BibleVerseMark> }
  | { type: 'devotion/complete'; date: string; ref: string }
  | { type: 'devotion/response'; date: string; ref: string; text: string; updatedAt: string }
  | { type: 'devotion/plan'; devotions: AiDevotion[] }
  | { type: 'ai/conversation/save'; conversation: AiConversation }
  | { type: 'ai/conversations/merge'; conversations: AiConversation[] }
  | { type: 'ai/conversation/delete'; id: string }
  | { type: 'ai/conversation/active'; id: string | null }
  | {
      type: 'onboarding/complete';
      subjects: Subject[];
      keepIds: string[];
      profile: Partial<Profile>;
    }
  | { type: 'import'; state: AppState }
  | { type: 'reset/progress' }
  | { type: 'reset/all' };

function pruneAttempts(attempts: Attempt[], validIds: Set<string>): Attempt[] {
  return attempts
    .map((a) => {
      const items = a.items.filter((i) => validIds.has(i.questionId));
      if (!items.length) return null;
      return { ...a, items, score: items.filter((i) => i.correct).length, total: items.length };
    })
    .filter((a): a is Attempt => a !== null);
}

function saveAiConversation(state: AppState, conversation: AiConversation): AppState {
  const conversations = [conversation, ...state.aiConversations.filter((item) => item.id !== conversation.id)]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 20);
  return {
    ...state,
    aiConversations: conversations,
    activeAiConversationId: conversation.id,
  };
}

function removeSubject(state: AppState, subjectId: string): AppState {
  const sourceIds = new Set(state.sources.filter((s) => s.subjectId === subjectId).map((s) => s.id));
  const removedQuestionIds = new Set(
    state.questions.filter((q) => q.subjectId === subjectId || (q.sourceId && sourceIds.has(q.sourceId))).map((q) => q.id)
  );
  const questions = state.questions.filter((q) => !removedQuestionIds.has(q.id));
  const valid = new Set(questions.map((q) => q.id));
  const progress = { ...state.progress };
  for (const id of removedQuestionIds) delete progress[id];
  return {
    ...state,
    subjects: state.subjects.filter((s) => s.id !== subjectId),
    sources: state.sources.filter((s) => s.subjectId !== subjectId),
    questions,
    progress,
    bookmarks: state.bookmarks.filter((id) => valid.has(id)),
    attempts: pruneAttempts(state.attempts, valid),
    videos: (state.videos ?? []).filter((video) => video.subjectId !== subjectId),
  };
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'hydrate':
      return action.state;
    case 'profile':
      return { ...state, profile: { ...state.profile, ...action.patch } };
    case 'settings':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    case 'messenger/alerts': {
      const existing = new Set(state.settings.messenger.alerts.map((alert) => alert.id));
      const fresh = action.alerts.filter((alert) => !existing.has(alert.id));
      if (!fresh.length) return state;
      const alerts = [...fresh, ...state.settings.messenger.alerts].slice(0, 120);
      return {
        ...state,
        settings: {
          ...state.settings,
          messenger: { ...state.settings.messenger, alerts },
        },
      };
    }
    case 'messenger/read': {
      const alerts = state.settings.messenger.alerts.map((alert) =>
        !action.id || alert.id === action.id ? { ...alert, read: true } : alert
      );
      return { ...state, settings: { ...state.settings, messenger: { ...state.settings.messenger, alerts } } };
    }
    case 'messenger/delete': {
      const alerts = state.settings.messenger.alerts.filter((alert) => alert.id !== action.id);
      return { ...state, settings: { ...state.settings, messenger: { ...state.settings.messenger, alerts } } };
    }
    case 'subject/add':
      return { ...state, subjects: [...state.subjects, action.subject] };
    case 'subject/update':
      return {
        ...state,
        subjects: state.subjects.map((s) => (s.id === action.id ? { ...s, ...action.patch } : s)),
      };
    case 'subject/toggle':
      return {
        ...state,
        subjects: state.subjects.map((s) => (s.id === action.id ? { ...s, active: !s.active } : s)),
      };
    case 'subject/delete':
      return removeSubject(state, action.id);
    case 'source/add': {
      const questions = [...state.questions, ...action.questions];
      const valid = new Set(questions.map((q) => q.id));
      return {
        ...state,
        sources: [...state.sources, action.source],
        questions,
        bookmarks: state.bookmarks.filter((id) => valid.has(id)),
      };
    }
    case 'source/update':
      return {
        ...state,
        sources: state.sources.map((s) => (s.id === action.id ? { ...s, ...action.patch } : s)),
      };
    case 'source/delete': {
      const questions = state.questions.filter((q) => q.sourceId !== action.id);
      const valid = new Set(questions.map((q) => q.id));
      const progress = { ...state.progress };
      for (const q of state.questions) {
        if (q.sourceId === action.id) delete progress[q.id];
      }
      return {
        ...state,
        sources: state.sources.filter((s) => s.id !== action.id),
        questions,
        progress,
        bookmarks: state.bookmarks.filter((id) => valid.has(id)),
        attempts: pruneAttempts(state.attempts, valid),
      };
    }
    case 'questions/add':
      return { ...state, questions: [...state.questions, ...action.questions] };
    case 'video/add':
      return { ...state, videos: [...(state.videos ?? []), action.video] };
    case 'video/update':
      return {
        ...state,
        videos: (state.videos ?? []).map((video) => (video.id === action.id ? { ...video, ...action.patch } : video)),
      };
    case 'video/delete':
      return { ...state, videos: (state.videos ?? []).filter((video) => video.id !== action.id) };
    case 'study/deletions': {
      let next = state;
      for (const subjectId of action.subjectIds ?? []) next = removeSubject(next, subjectId);
      const deletedSources = new Set(action.sourceIds);
      const deletedQuestions = new Set(action.questionIds);
      const questions = next.questions.filter(
        (question) =>
          !deletedQuestions.has(question.id) && !(question.sourceId && deletedSources.has(question.sourceId))
      );
      const sources = next.sources.filter((source) => !deletedSources.has(source.id));
      if (questions.length === next.questions.length && sources.length === next.sources.length) return next;
      const valid = new Set(questions.map((question) => question.id));
      const progress = { ...next.progress };
      for (const question of next.questions) {
        if (!valid.has(question.id)) delete progress[question.id];
      }
      return {
        ...next,
        sources,
        questions,
        progress,
        bookmarks: next.bookmarks.filter((id) => valid.has(id)),
        attempts: pruneAttempts(next.attempts, valid),
      };
    }
    case 'study/merge': {
      const subjectIds = new Set(state.subjects.map((subject) => subject.id));
      const subjects = action.subjects.filter((subject) => subject?.id && !subjectIds.has(subject.id));
      const questionIds = new Set(state.questions.map((question) => question.id));
      const questions = action.questions.filter(
        (question) =>
          question?.id &&
          !questionIds.has(question.id) &&
          (subjectIds.has(question.subjectId) || subjects.some((subject) => subject.id === question.subjectId))
      );
      if (!subjects.length && !questions.length) return state;
      return { ...state, subjects: [...state.subjects, ...subjects], questions: [...state.questions, ...questions] };
    }
    case 'question/update':
      return {
        ...state,
        questions: state.questions.map((q) => (q.id === action.id ? { ...q, ...action.patch } : q)),
      };
    case 'question/delete': {
      const questions = state.questions.filter((q) => q.id !== action.id);
      const progress = { ...state.progress };
      delete progress[action.id];
      return {
        ...state,
        questions,
        progress,
        bookmarks: state.bookmarks.filter((id) => id !== action.id),
        attempts: pruneAttempts(state.attempts, new Set(questions.map((q) => q.id))),
      };
    }
    case 'bookmark/toggle':
      return {
        ...state,
        bookmarks: state.bookmarks.includes(action.id)
          ? state.bookmarks.filter((id) => id !== action.id)
          : [...state.bookmarks, action.id],
      };
    case 'attempt/record': {
      const attempt = action.attempt;
      const progress = { ...state.progress };
      for (const item of attempt.items) {
        progress[item.questionId] = applyResult(progress[item.questionId], item.correct, new Date(attempt.finishedAt));
      }
      const key = todayKey(new Date(attempt.finishedAt));
      const day = state.activity[key] ?? { answered: 0, correct: 0, minutes: 0 };
      return {
        ...state,
        attempts: [...state.attempts, attempt],
        progress,
        activity: {
          ...state.activity,
          [key]: {
            answered: day.answered + attempt.items.length,
            correct: day.correct + attempt.score,
            minutes: day.minutes + attempt.durationSec / 60,
          },
        },
      };
    }
    case 'verse/favorite':
      return {
        ...state,
        verseFavorites: state.verseFavorites.includes(action.index)
          ? state.verseFavorites.filter((i) => i !== action.index)
          : [...state.verseFavorites, action.index],
      };
    case 'verse/note':
      return {
        ...state,
        verseNotes: { ...state.verseNotes, [action.index]: action.note },
      };
    case 'bible/mark':
      return {
        ...state,
        bibleMarks: {
          ...state.bibleMarks,
          [action.ref]: {
            ...(state.bibleMarks[action.ref] ?? {}),
            ...action.patch,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    case 'devotion/complete':
      return {
        ...state,
        devotionLog: { ...state.devotionLog, [action.date]: action.ref },
      };
    case 'devotion/plan': {
      const aiDevotions = { ...state.aiDevotions };
      for (const devotion of action.devotions) aiDevotions[devotion.date] = devotion;
      return { ...state, aiDevotions };
    }
    case 'devotion/response': {
      const key = `${action.date}::${action.ref}`;
      return {
        ...state,
        devotionResponses: {
          ...state.devotionResponses,
          [key]: { date: action.date, ref: action.ref, text: action.text, updatedAt: action.updatedAt },
        },
      };
    }
    case 'ai/conversation/save':
      return saveAiConversation(state, action.conversation);
    case 'ai/conversations/merge': {
      const byId = new Map(state.aiConversations.map((conversation) => [conversation.id, conversation]));
      for (const conversation of action.conversations) {
        if (!conversation?.id) continue;
        const existing = byId.get(conversation.id);
        if (!existing || String(conversation.updatedAt || '') > String(existing.updatedAt || '')) {
          byId.set(conversation.id, conversation);
        }
      }
      const conversations = [...byId.values()]
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
        .slice(0, 20);
      return {
        ...state,
        aiConversations: conversations,
        activeAiConversationId:
          state.activeAiConversationId && byId.has(state.activeAiConversationId)
            ? state.activeAiConversationId
            : conversations[0]?.id ?? null,
      };
    }
    case 'ai/conversation/delete': {
      const conversations = state.aiConversations.filter((item) => item.id !== action.id);
      return {
        ...state,
        aiConversations: conversations,
        activeAiConversationId:
          state.activeAiConversationId === action.id
            ? conversations[0]?.id ?? null
            : state.activeAiConversationId,
      };
    }
    case 'ai/conversation/active':
      return { ...state, activeAiConversationId: action.id };
    case 'onboarding/complete': {
      const keep = new Set(action.keepIds);
      let next = state;
      for (const s of state.subjects) {
        if (s.starter && !keep.has(s.id)) next = removeSubject(next, s.id);
      }
      const existingNames = new Set(next.subjects.map((s) => s.name.toLowerCase()));
      const added = action.subjects.filter((s) => !existingNames.has(s.name.toLowerCase()));
      return {
        ...next,
        subjects: [...next.subjects, ...added],
        profile: { ...next.profile, ...action.profile, onboarded: true },
      };
    }
    case 'import': {
      return action.state;
    }
    case 'reset/progress':
      return { ...state, progress: {}, attempts: [], activity: {} };
    case 'reset/all':
      return createSeedState();
    default:
      return state;
  }
}

export function migrateState(raw: AppState): AppState {
  const seed = createSeedState();
  const storedQuestions = raw.questions ?? seed.questions;
  const needsShuffle = (raw.version ?? 1) < 2;
  const needsApplicationItems = (raw.version ?? 1) < 3;
  const needsBoardSubjects = (raw.version ?? 1) < 4 && !raw.profile?.onboarded;
  const needsVideoLibrary = (raw.version ?? 1) < 5;
  const needsAiProxy = (raw.version ?? 1) < 6;
  const needsCurrentAiModel = (raw.version ?? 1) < 7;
  const reordered = new Map<string, { previous: string[]; next: string[] }>();
  const questions = needsShuffle
    ? storedQuestions.map((question) => {
        const randomized = randomizeChoices(question.choices, question.answer);
        reordered.set(question.id, { previous: question.choices, next: randomized.choices });
        return { ...question, choices: randomized.choices, answer: randomized.answer };
      })
    : storedQuestions;
  const legacy = raw.settings as unknown as {
    geminiApiKey?: string;
    geminiModel?: string;
    geminiModels?: string[];
    geminiConnected?: boolean;
    useGeminiForQuestions?: boolean;
  };
  let provider = raw.settings?.aiProvider ?? 'gemini';
  const apiKey = raw.settings?.aiApiKey ?? legacy.geminiApiKey ?? '';
  if (needsAiProxy && provider === 'gemini' && !apiKey.trim()) provider = 'skyprep';
  let rawModel = raw.settings?.aiModel ?? legacy.geminiModel ?? '';
  if (provider === 'skyprep' && needsCurrentAiModel) rawModel = defaultModelForProvider('skyprep');
  const providerDefault = defaultModelForProvider(provider);
  const model =
    provider === 'gemini'
      ? !rawModel || rawModel === 'gemini-2.5-flash'
        ? defaultModelForProvider('gemini')
        : rawModel
      : provider === 'skyprep'
        ? rawModel || defaultModelForProvider('skyprep')
        : rawModel || providerDefault;
  const storedModels = raw.settings?.aiModels ?? legacy.geminiModels ?? [];
  const models =
    provider === 'gemini' || provider === 'skyprep'
      ? mergeGeminiModels(GEMINI_MODELS, storedModels)
      : storedModels.length
        ? storedModels
        : providerModels(provider);
  const baseUrl =
    provider === 'skyprep'
      ? ''
      : raw.settings?.aiBaseUrl ?? providerInfo(provider)?.defaultBaseUrl ?? seed.settings.aiBaseUrl;

  const attempts = (raw.attempts ?? []).map((attempt) => {
    if (!needsShuffle) return attempt;
    return {
      ...attempt,
      items: attempt.items.map((item) => {
        const mapping = reordered.get(item.questionId);
        if (!mapping || item.choice == null) return item;
        const chosenText = mapping.previous[item.choice];
        const nextChoice = chosenText === undefined ? -1 : mapping.next.indexOf(chosenText);
        return nextChoice >= 0 ? { ...item, choice: nextChoice } : item;
      }),
    };
  });
  const rawSubjects = raw.subjects ?? seed.subjects;
  const rawSources = raw.sources ?? seed.sources;
  const subjectIds = new Set(rawSubjects.map((subject) => subject.id));
  const existingSubjectNames = new Set(rawSubjects.map((subject) => subject.name.toLowerCase()));
  const boardSubjects = needsBoardSubjects
    ? seed.subjects.filter((subject) => !existingSubjectNames.has(subject.name.toLowerCase()))
    : [];
  // Older migrations added every catalog subject, including ones never chosen at onboarding.
  // Pause the empty ones so practice, upload, and filters only show subjects with real material.
  const subjectsWithData = new Set([
    ...questions.map((question) => question.subjectId),
    ...rawSources.map((source) => source.subjectId),
    ...(raw.videos ?? []).map((video) => video.subjectId),
  ]);
  const cleanedSubjects =
    (raw.version ?? 1) < 8 && raw.profile?.onboarded && subjectsWithData.size
      ? rawSubjects.map((subject) =>
          subject.starter && subject.active && !subjectsWithData.has(subject.id)
            ? { ...subject, active: false }
            : subject
        )
      : rawSubjects;
  const existingQuestionIds = new Set(questions.map((question) => question.id));
  const applicationQuestions = needsApplicationItems
    ? seed.questions.filter(
        (question) =>
          question.type === 'application' &&
          subjectIds.has(question.subjectId) &&
          !existingQuestionIds.has(question.id)
      )
    : [];

  const legacySettings = raw.settings as unknown as {
    whatsapp?: Partial<MessengerSettings> & { alerts?: PrivateAlert[] };
    facebook?: { enabled?: boolean; relayUrl?: string; relayToken?: string; autoOpen?: boolean };
    messenger?: Partial<MessengerSettings>;
  };
  const legacyPrivateInbox = legacySettings?.whatsapp;
  const legacyRelay = legacySettings?.facebook;
  const legacyPrivate: Partial<MessengerSettings> = {
    ...legacyPrivateInbox,
    ...legacySettings?.messenger,
    relayUrl: legacyRelay?.relayUrl || legacyPrivateInbox?.relayUrl || '',
    relayToken: legacyRelay?.relayToken || legacyPrivateInbox?.relayToken || '',
    enabled: legacyRelay?.enabled ?? legacyPrivateInbox?.enabled ?? false,
    autoOpen: legacyRelay?.autoOpen ?? legacyPrivateInbox?.autoOpen ?? true,
    alerts: (legacyPrivateInbox?.alerts ?? legacySettings?.messenger?.alerts ?? []).map((alert) => ({
      id: alert.id,
      from: alert.from,
      text: alert.text,
      receivedAt: alert.receivedAt,
      read: alert.read,
    })),
  };

  return {
    ...seed,
    ...raw,
    profile: { ...seed.profile, ...raw.profile },
    settings: {
      ...seed.settings,
      ...raw.settings,
      background: raw.settings?.background ?? seed.settings.background,
      aiProvider: provider,
      aiApiKey: apiKey,
      aiModel: model,
      aiModels: models,
      aiBaseUrl: baseUrl,
      aiConnected:
        provider === 'skyprep'
          ? SUPABASE_READY
          : raw.settings?.aiConnected ?? legacy.geminiConnected ?? Boolean(apiKey.trim()),
      useAiForQuestions:
        raw.settings?.useAiForQuestions ?? legacy.useGeminiForQuestions ?? true,
      messenger: {
        ...seed.settings.messenger,
        ...legacyPrivate,
      },
    },
    version: 8,
    subjects: [...cleanedSubjects, ...boardSubjects],
    sources: rawSources,
    questions: [...questions, ...applicationQuestions],
    attempts,
    progress: raw.progress ?? {},
    bookmarks: raw.bookmarks ?? [],
    activity: raw.activity ?? {},
    verseFavorites: raw.verseFavorites ?? [],
    verseNotes: raw.verseNotes ?? {},
    bibleMarks: raw.bibleMarks ?? {},
    devotionLog: raw.devotionLog ?? {},
    devotionResponses: raw.devotionResponses ?? {},
    aiDevotions: raw.aiDevotions ?? {},
    aiConversations: raw.aiConversations ?? [],
    activeAiConversationId:
      raw.activeAiConversationId ?? raw.aiConversations?.[0]?.id ?? null,
    videos: needsVideoLibrary ? [] : raw.videos ?? [],
  };
}

interface AppContextValue {
  state: AppState;
  dispatch: Dispatch<Action>;
  ready: boolean;
  saveStatus: 'idle' | 'saving' | 'saved';
  syncStatus: SyncStatus;
  pendingSync: number;
  syncNow: () => Promise<{ status: SyncStatus; synced: number; pending: number }>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ accountId, children }: { accountId: string; children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, createSeedState);
  const [ready, setReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [pendingSync, setPendingSync] = useState(0);
  const hydrated = useRef(false);
  const studySyncBusy = useRef(false);

  const syncStudyLibrary = useCallback(async () => {
    if (studySyncBusy.current || !navigator.onLine) return;
    const session = loadSession();
    if (!session?.token || session.offline) return;
    studySyncBusy.current = true;
    try {
      await flushStudyDeletes();
      let deletions = { sourceIds: [] as string[], questionIds: [] as string[], subjectIds: [] as string[] };
      try {
        deletions = await pullStudyDeletions();
      } catch {
        // Older servers may not expose the deletion feed; local tombstones still protect this device.
      }
      if (deletions.sourceIds.length || deletions.questionIds.length || deletions.subjectIds.length) {
        dispatch({ type: 'study/deletions', ...deletions });
      }
      const deletedSources = new Set(deletions.sourceIds);
      const deletedQuestions = new Set(deletions.questionIds);
      const deletedSubjects = new Set(deletions.subjectIds);
      const pushableQuestions = state.questions.filter(
        (question) =>
          !deletedSubjects.has(question.subjectId) &&
          !deletedQuestions.has(question.id) &&
          !(question.sourceId && deletedSources.has(question.sourceId))
      );
      await pushSubjects(state.subjects);
      await pushQuestions(pushableQuestions);
      await pushAiConversations(state.aiConversations);
      const [remoteSubjects, remoteQuestions, remoteConversations] = await Promise.all([
        pullSubjects(),
        pullQuestions(),
        pullAiConversations(),
      ]);
      const localSubjectIds = new Set(state.subjects.map((subject) => subject.id));
      const localQuestionIds = new Set(state.questions.map((question) => question.id));
      const subjects = remoteSubjects.filter(
        (subject) => subject?.id && !deletedSubjects.has(subject.id) && !localSubjectIds.has(subject.id)
      );
      const questions = remoteQuestions.filter(
        (question) =>
          question?.id &&
          !deletedSubjects.has(question.subjectId) &&
          !localQuestionIds.has(question.id) &&
          !deletedQuestions.has(question.id) &&
          !(question.sourceId && deletedSources.has(question.sourceId)) &&
          (localSubjectIds.has(question.subjectId) || subjects.some((subject) => subject.id === question.subjectId))
      );
      if (subjects.length || questions.length) {
        dispatch({ type: 'study/merge', subjects, questions });
      }
      const localConversations = new Map(
        state.aiConversations.map((conversation) => [conversation.id, conversation])
      );
      const conversations = remoteConversations.filter((conversation) => {
        const existing = localConversations.get(conversation.id);
        return !existing || String(conversation.updatedAt || '') > String(existing.updatedAt || '');
      });
      if (conversations.length) {
        dispatch({ type: 'ai/conversations/merge', conversations });
      }
    } catch {
      // Keep local study data usable; the next online/manual sync retries.
    } finally {
      studySyncBusy.current = false;
    }
  }, [state.aiConversations, state.questions, state.subjects]);

  const syncNow = useCallback(async () => {
    setSyncStatus('syncing');
    const result = await flushPendingAttempts();
    await syncStudyLibrary();
    setSyncStatus(result.status);
    setPendingSync(result.pending);
    return result;
  }, [syncStudyLibrary]);

  useEffect(() => {
    let cancelled = false;
    loadState(accountId)
      .then((stored) => {
        if (cancelled) return;
        if (stored) dispatch({ type: 'hydrate', state: migrateState(stored) });
      })
      .finally(() => {
        if (!cancelled) {
          hydrated.current = true;
          setReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  useEffect(() => {
    if (!ready || !hydrated.current) return;
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      saveState(accountId, state).then(() => setSaveStatus('saved'));
    }, 350);
    return () => clearTimeout(timer);
  }, [accountId, state, ready]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => void syncStudyLibrary(), 900);
    return () => window.clearTimeout(timer);
  }, [ready, syncStudyLibrary]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => void maybeMigrateFilesToR2(), 8000);
    return () => window.clearTimeout(timer);
  }, [ready, accountId]);

  useEffect(() => {
    if (!ready) return;
    const pending = queueUnsyncedAttempts(state.attempts, state.subjects);
    setPendingSync(pending);
    if (!pending) {
      setSyncStatus(navigator.onLine ? 'idle' : 'offline');
      return;
    }
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }
    let cancelled = false;
    setSyncStatus('syncing');
    flushPendingAttempts().then((result) => {
      if (cancelled) return;
      setSyncStatus(result.status);
      setPendingSync(result.pending);
    });
    return () => {
      cancelled = true;
    };
  }, [ready, state.attempts, state.subjects]);

  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    let running = false;

    const run = async () => {
      if (cancelled || running || !navigator.onLine) return;
      const session = loadSession();
      if (!session?.token || session.offline) {
        if (!cancelled) setSyncStatus('signed-out');
        return;
      }
      running = true;
      try {
        const result = await flushPendingAttempts();
        if (!cancelled) {
          setSyncStatus(result.status);
          setPendingSync(result.pending);
        }
        await syncStudyLibrary();
      } finally {
        running = false;
      }
    };

    const online = () => void run();
    const offline = () => setSyncStatus('offline');
    const visible = () => {
      if (document.visibilityState === 'visible') void run();
    };
    const focus = () => void run();
    const timer = window.setInterval(() => {
      if (navigator.onLine && document.visibilityState === 'visible') void run();
    }, 90_000);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    window.addEventListener('focus', focus);
    document.addEventListener('visibilitychange', visible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      window.removeEventListener('focus', focus);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [ready, syncStudyLibrary]);

  const value = useMemo(
    () => ({ state, dispatch, ready, saveStatus, syncStatus, pendingSync, syncNow }),
    [state, ready, saveStatus, syncStatus, pendingSync, syncNow]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
