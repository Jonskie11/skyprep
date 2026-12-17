import type { AiConversation, Question, Subject } from '../types';
import { loadSession } from './skychat';
import { getSupabase, setSessionTokens, tokenClient, tokenUserId } from './supabase';

const AI_DELETE_KEY = 'skyprep.ai-deleted';
const AI_DELETE_OWNER_KEY = 'skyprep.ai-deleted.owner';
const STUDY_DELETE_KEY = 'skyprep.study-deleted';

function aiDeleteKey(): string | null {
  const accountId = loadSession()?.user?.id;
  if (!accountId) return null;
  const key = `${AI_DELETE_KEY}.${accountId}`;
  try {
    if (!localStorage.getItem(key)) {
      const owner = localStorage.getItem(AI_DELETE_OWNER_KEY) || '';
      const legacy = localStorage.getItem(AI_DELETE_KEY);
      if (legacy && (!owner || owner === accountId)) {
        localStorage.setItem(key, legacy);
        localStorage.setItem(AI_DELETE_OWNER_KEY, accountId);
        localStorage.removeItem(AI_DELETE_KEY);
      }
    }
  } catch {
    // Storage can be unavailable; deletes are best-effort.
  }
  return key;
}

function pendingAiDeletes(): string[] {
  const key = aiDeleteKey();
  if (!key) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function savePendingAiDeletes(ids: string[]): void {
  const key = aiDeleteKey();
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify([...new Set(ids)]));
  } catch {
    // Deletion still applies locally; sync retries on the next successful write.
  }
}

function studyDeleteKey(kind: 'sources' | 'questions'): string | null {
  const accountId = loadSession()?.user?.id;
  return accountId ? `${STUDY_DELETE_KEY}.${kind}.${accountId}` : null;
}

function readStudyDeletes(kind: 'sources' | 'questions'): string[] {
  const key = studyDeleteKey(kind);
  if (!key) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function writeStudyDeletes(kind: 'sources' | 'questions', ids: string[]): void {
  const key = studyDeleteKey(kind);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify([...new Set(ids)]));
  } catch {
    // The local library is already updated; sync retries on the next write.
  }
}

export function pendingStudyDeletes(): { sourceIds: string[]; questionIds: string[] } {
  return { sourceIds: readStudyDeletes('sources'), questionIds: readStudyDeletes('questions') };
}

export function queueSourceDelete(sourceId: string, questionIds: string[] = []): void {
  if (!sourceId) return;
  writeStudyDeletes('sources', [...readStudyDeletes('sources'), sourceId]);
  if (questionIds.length) {
    writeStudyDeletes('questions', [...readStudyDeletes('questions'), ...questionIds]);
  }
}

export function queueQuestionDelete(questionId: string): void {
  if (!questionId) return;
  writeStudyDeletes('questions', [...readStudyDeletes('questions'), questionId]);
}

async function studyClient() {
  const session = loadSession();
  if (!session?.token || session.offline) throw new Error('Sign in to sync your study library.');
  const supabase = getSupabase();
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session && data.session.user.id === session.user.id) {
      return { client: supabase, ownerId: data.session.user.id };
    }
    if (session.refreshToken) {
      const refreshed = await setSessionTokens(session.token, session.refreshToken);
      if (refreshed) return { client: supabase, ownerId: refreshed.user.id };
    }
  }
  const client = tokenClient(session.token);
  const ownerId = tokenUserId(session.token) || session.user.id;
  if (!client) throw new Error('Supabase is not configured for this build.');
  return { client, ownerId };
}

async function flushAiDeletes(): Promise<void> {
  const ids = pendingAiDeletes();
  if (!ids.length) return;
  const { client, ownerId } = await studyClient();
  const rows = ids.map((target_id) => ({ owner_id: ownerId, kind: 'ai', target_id }));
  await client.from('study_deletions').upsert(rows, { onConflict: 'owner_id,kind,target_id' });
  await client.from('study_ai_conversations').delete().in('id', ids);
  savePendingAiDeletes([]);
}

export async function flushStudyDeletes(): Promise<void> {
  const { sourceIds, questionIds } = pendingStudyDeletes();
  if (!sourceIds.length && !questionIds.length) return;
  const { client, ownerId } = await studyClient();
  const rows = [
    ...sourceIds.map((target_id) => ({ owner_id: ownerId, kind: 'sources', target_id })),
    ...questionIds.map((target_id) => ({ owner_id: ownerId, kind: 'questions', target_id })),
  ];
  await client.from('study_deletions').upsert(rows, { onConflict: 'owner_id,kind,target_id' });
  if (sourceIds.length) {
    await client.from('study_questions').delete().in('source_id', sourceIds);
  }
  if (questionIds.length) {
    await client.from('study_questions').delete().in('id', questionIds);
  }
  writeStudyDeletes('sources', []);
  writeStudyDeletes('questions', []);
}

export interface CloudMaterial {
  id: string;
  name: string;
  mime: string;
  size: number;
  sourceId?: string | null;
  createdAt: string;
  url: string;
  driveUrl?: string | null;
  driveSyncedAt?: string | null;
  driveError?: string | null;
}

export interface StudyDeletions {
  sourceIds: string[];
  questionIds: string[];
}

export interface DriveStatus {
  connected: boolean;
  account?: string;
  folder?: { id: string; name: string; url?: string };
  error?: string;
}

export function studyCloudReady(): boolean {
  const session = loadSession();
  return Boolean(session?.token && !session.offline);
}

function materialFromRow(row: Record<string, unknown>, url: string): CloudMaterial {
  return {
    id: String(row.id),
    name: String(row.original_name || 'study-material'),
    mime: String(row.mime || 'application/octet-stream'),
    size: Number(row.size || 0),
    sourceId: row.source_id ? String(row.source_id) : null,
    createdAt: String(row.created_at || ''),
    url,
  };
}

async function signedMaterial(client: ReturnType<typeof tokenClient>, row: Record<string, unknown>) {
  if (!client) return '';
  const bucket = String(row.bucket || 'study-materials');
  const path = String(row.path || '');
  if (!path) return '';
  const { data } = await client.storage.from(bucket).createSignedUrl(path, 60 * 60);
  return data?.signedUrl || '';
}

export async function pushSubjects(subjects: Subject[]): Promise<void> {
  if (!subjects.length) return;
  const { client, ownerId } = await studyClient();
  for (let offset = 0; offset < subjects.length; offset += 100) {
    const rows = subjects.slice(offset, offset + 100).map((subject) => ({
      id: subject.id,
      owner_id: ownerId,
      name: subject.name,
      created_at: subject.createdAt,
      synced_at: new Date().toISOString(),
      payload: subject,
    }));
    const { error } = await client.from('study_subjects').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(error.message);
  }
}

export async function pushQuestions(questions: Question[]): Promise<void> {
  const { sourceIds, questionIds } = pendingStudyDeletes();
  const deletedSources = new Set(sourceIds);
  const deletedQuestions = new Set(questionIds);
  const live = questions.filter(
    (question) => !deletedQuestions.has(question.id) && !(question.sourceId && deletedSources.has(question.sourceId))
  );
  if (!live.length) return;
  const { client, ownerId } = await studyClient();
  for (let offset = 0; offset < live.length; offset += 200) {
    const rows = live.slice(offset, offset + 200).map((question) => ({
      id: question.id,
      owner_id: ownerId,
      subject_id: question.subjectId,
      source_id: question.sourceId || null,
      created_at: question.createdAt,
      synced_at: new Date().toISOString(),
      payload: question,
    }));
    const { error } = await client.from('study_questions').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(error.message);
  }
}

export async function pullSubjects(): Promise<Subject[]> {
  const { client, ownerId } = await studyClient();
  const { data, error } = await client
    .from('study_subjects')
    .select('payload')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []).map((row) => row.payload as Subject).filter(Boolean);
}

export async function pullQuestions(): Promise<Question[]> {
  const { client, ownerId } = await studyClient();
  const { data, error } = await client
    .from('study_questions')
    .select('payload')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  const { sourceIds, questionIds } = pendingStudyDeletes();
  const deletedSources = new Set(sourceIds);
  const deletedQuestions = new Set(questionIds);
  return (data || [])
    .map((row) => row.payload as Question)
    .filter(
      (question) =>
        question?.id &&
        !deletedQuestions.has(question.id) &&
        !(question.sourceId && deletedSources.has(question.sourceId))
    );
}

export async function pushAiConversations(conversations: AiConversation[]): Promise<void> {
  const deleted = new Set(pendingAiDeletes());
  const live = conversations.filter((conversation) => conversation?.id && !deleted.has(conversation.id));
  if (!live.length) return;
  const { client, ownerId } = await studyClient();
  for (let offset = 0; offset < live.length; offset += 10) {
    const rows = live.slice(offset, offset + 10).map((conversation) => ({
      id: conversation.id,
      owner_id: ownerId,
      title: conversation.title || '',
      created_at: conversation.createdAt,
      updated_at: conversation.updatedAt,
      synced_at: new Date().toISOString(),
      payload: conversation,
    }));
    const { error } = await client.from('study_ai_conversations').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(error.message);
  }
}

export async function pullAiConversations(): Promise<AiConversation[]> {
  await flushAiDeletes();
  const deleted = new Set(pendingAiDeletes());
  const { client, ownerId } = await studyClient();
  const { data, error } = await client
    .from('study_ai_conversations')
    .select('payload')
    .eq('owner_id', ownerId)
    .order('updated_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || [])
    .map((row) => row.payload as AiConversation)
    .filter((conversation) => conversation?.id && !deleted.has(conversation.id));
}

export async function deleteAiConversation(id: string): Promise<void> {
  if (!id) return;
  savePendingAiDeletes([...pendingAiDeletes(), id]);
  await flushAiDeletes();
}

export async function uploadMaterial(file: File, sourceId: string): Promise<CloudMaterial> {
  const { client, ownerId } = await studyClient();
  const id = crypto.randomUUID();
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'study-material';
  const path = `${ownerId}/${id}/${safe}`;
  const { error: uploadError } = await client.storage.from('study-materials').upload(path, file, {
    contentType: file.type || 'application/octet-stream',
    upsert: false,
  });
  if (uploadError) throw new Error(uploadError.message);
  const { data, error } = await client
    .from('study_materials')
    .insert({
      id,
      owner_id: ownerId,
      original_name: file.name,
      mime: file.type || 'application/octet-stream',
      size: file.size,
      bucket: 'study-materials',
      path,
      source_id: sourceId,
    })
    .select('*')
    .single();
  if (error) {
    await client.storage.from('study-materials').remove([path]);
    throw new Error(error.message);
  }
  return materialFromRow(data, await signedMaterial(client, data));
}

export async function listMaterials(): Promise<CloudMaterial[]> {
  const { client, ownerId } = await studyClient();
  const { data, error } = await client
    .from('study_materials')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return Promise.all((data || []).map(async (row) => materialFromRow(row, await signedMaterial(client, row))));
}

export async function pullStudyDeletions(): Promise<StudyDeletions> {
  const { client, ownerId } = await studyClient();
  const { data, error } = await client.from('study_deletions').select('kind, target_id').eq('owner_id', ownerId);
  if (error) throw new Error(error.message);
  const sourceIds: string[] = [];
  const questionIds: string[] = [];
  for (const row of data || []) {
    if (row.kind === 'sources') sourceIds.push(row.target_id);
    if (row.kind === 'questions') questionIds.push(row.target_id);
  }
  return { sourceIds, questionIds };
}

export async function getDriveStatus(): Promise<DriveStatus> {
  return { connected: false, error: 'Google Drive backup needs a Supabase Edge Function in this build.' };
}

export async function getDriveConnectUrl(_native = false): Promise<{ url: string; redirectUri: string }> {
  throw new Error('Google Drive backup needs a Supabase Edge Function in this build.');
}

export async function syncMaterialToDrive(_id: string): Promise<CloudMaterial> {
  throw new Error('Google Drive backup needs a Supabase Edge Function in this build.');
}

export async function backupMaterialsToDrive(): Promise<{ total: number; synced: number; failed: number }> {
  throw new Error('Google Drive backup needs a Supabase Edge Function in this build.');
}

export function materialUrl(material: CloudMaterial): string {
  return material.url || '';
}

export async function fetchMaterialBlob(materialId: string): Promise<Blob | null> {
  const materials = await listMaterials();
  const material = materials.find((item) => item.id === materialId);
  if (!material?.url) return null;
  const response = await fetch(material.url);
  if (!response.ok) return null;
  return response.blob();
}

export async function downloadMaterial(material: CloudMaterial): Promise<void> {
  const url = materialUrl(material);
  if (!url) throw new Error('This material has no download link.');
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Download failed (${response.status}).`);
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = material.name || 'study-material';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
