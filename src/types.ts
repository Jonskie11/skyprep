import type { Devotion } from './lib/verses';
export type ID = string;

export type Accent = 'sky' | 'azure' | 'dawn' | 'mint' | 'rose' | 'violet' | 'sunset' | 'neon';
export type Theme = 'light' | 'dark' | 'system' | 'black' | 'gray' | 'love';
export type BackgroundTheme = 'clouds' | 'aurora' | 'neon' | 'stars' | 'minimal';

export interface Subject {
  id: ID;
  name: string;
  icon: string;
  color: string;
  description?: string;
  active: boolean;
  createdAt: string;
  starter?: boolean;
}

export type SourceKind = 'notes' | 'pdf' | 'docx' | 'text' | 'imported' | 'slides' | 'sheet' | 'rich';

export interface SourceDoc {
  id: ID;
  subjectId: ID;
  title: string;
  author?: string;
  kind: SourceKind;
  fileName?: string;
  text: string;
  pages?: string[];
  wordCount: number;
  createdAt: string;
  generatedCount: number;
  materialId?: string;
  starter?: boolean;
}

export type QuestionType =
  | 'definition'
  | 'cloze'
  | 'author'
  | 'acronym'
  | 'date'
  | 'manual'
  | 'imported'
  | 'truefalse'
  | 'application'
  | 'seed';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Question {
  id: ID;
  subjectId: ID;
  sourceId?: ID;
  author?: string;
  topic?: string;
  type: QuestionType;
  stem: string;
  choices: string[];
  answer: number;
  explanation: string;
  excerpt?: string;
  page?: number;
  difficulty: Difficulty;
  tags: string[];
  createdAt: string;
  origin: 'generated' | 'manual' | 'seed' | 'imported';
}

export interface VideoItem {
  id: ID;
  subjectId: ID;
  videoId: string;
  url: string;
  title: string;
  channel?: string;
  description?: string;
  thumbnail?: string;
  notes?: string;
  transcript?: string;
  createdAt: string;
  lastWatchedAt?: string;
  watchCount: number;
  favorite?: boolean;
}

export interface AttemptItem {
  questionId: ID;
  choice: number | null;
  correct: boolean;
  flagged: boolean;
  timeSpent: number;
}

export type StudyMode = 'review' | 'exam' | 'drill' | 'flashcard';

export interface Attempt {
  id: ID;
  mode: StudyMode;
  subjectIds: ID[];
  label?: string;
  startedAt: string;
  finishedAt: string;
  limitSec?: number;
  durationSec: number;
  items: AttemptItem[];
  score: number;
  total: number;
}

export interface QuestionProgress {
  seen: number;
  correct: number;
  streak: number;
  level: number;
  lastResult: 'correct' | 'wrong' | null;
  lastSeen: string | null;
  dueAt: string | null;
}

export interface DayActivity {
  answered: number;
  correct: number;
  minutes: number;
}

export interface Profile {
  name: string;
  examName: string;
  examDate: string | null;
  dailyGoal: number;
  passingScore: number;
  onboarded: boolean;
  guideSeen: boolean;
  createdAt: string;
}

export type AiProvider =
  | 'skyprep'
  | 'gemini'
  | 'openai'
  | 'groq'
  | 'anthropic'
  | 'openrouter'
  | 'mistral'
  | 'cerebras'
  | 'together'
  | 'deepseek'
  | 'xai'
  | 'ollama'
  | 'lmstudio'
  | 'custom'
  | 'webllm';

export interface PrivateAlert {
  id: string;
  from: string;
  text: string;
  receivedAt: string;
  read: boolean;
}

export interface MessengerSettings {
  enabled: boolean;
  pinHash: string;
  pinSalt: string;
  relayUrl: string;
  relayToken: string;
  alerts: PrivateAlert[];
  notificationSound: boolean;
  autoOpen: boolean;
}

export interface Settings {
  accent: Accent;
  theme: Theme;
  background: BackgroundTheme;
  defaultSecondsPerQuestion: number;
  sound: boolean;
  aiProvider: AiProvider;
  aiApiKey: string;
  aiModel: string;
  aiModels: string[];
  aiBaseUrl: string;
  aiConnected: boolean;
  useAiForQuestions: boolean;
  messenger: MessengerSettings;
}

export interface DevotionResponse {
  date: string;
  ref: string;
  text: string;
  updatedAt: string;
}

export type AiAttachmentKind = 'image' | 'document';

export interface AiAttachment {
  id: string;
  kind: AiAttachmentKind;
  name: string;
  mime: string;
  size: number;
  /** Extracted text for documents. Images use dataUrl instead. */
  text?: string;
  dataUrl?: string;
  truncated?: boolean;
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: AiAttachment[];
}

export type BibleHighlight = 'sky' | 'amber' | 'green';

export interface BibleVerseMark {
  highlight?: BibleHighlight;
  bookmarked?: boolean;
  note?: string;
  text?: string;
  updatedAt?: string;
}

export interface AiDevotion extends Devotion {
  date: string;
  verseRef: string;
  verseText: string;
  createdAt: string;
}

export interface AiConversation {
  id: ID;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AiChatMessage[];
}

export interface AppState {
  version: number;
  profile: Profile;
  settings: Settings;
  subjects: Subject[];
  sources: SourceDoc[];
  questions: Question[];
  attempts: Attempt[];
  progress: Record<ID, QuestionProgress>;
  bookmarks: ID[];
  activity: Record<string, DayActivity>;
  verseFavorites: number[];
  verseNotes: Record<number, string>;
  bibleMarks: Record<string, BibleVerseMark>;
  devotionLog: Record<string, string>;
  devotionResponses: Record<string, DevotionResponse>;
  aiDevotions: Record<string, AiDevotion>;
  aiConversations: AiConversation[];
  activeAiConversationId: ID | null;
  videos: VideoItem[];
}

export interface GeneratedQuestion {
  type: QuestionType;
  stem: string;
  choices: string[];
  answer: number;
  explanation: string;
  excerpt: string;
  page?: number;
  difficulty: Difficulty;
  tags: string[];
  author?: string;
}

export interface StudySession {
  id: ID;
  mode: StudyMode;
  label: string;
  questionIds: ID[];
  subjectIds: ID[];
  limitSec: number | null;
  startedAt: string;
}

export interface SessionAnswer {
  questionId: ID;
  choice: number | null;
  flagged: boolean;
  timeSpent: number;
  correct: boolean;
}
