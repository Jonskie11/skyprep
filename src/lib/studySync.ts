import type { AiConversation, Question, Subject } from '../types';
import { loadSession } from './skychat';
import { getSupabase, setSessionTokens, tokenClient, tokenUserId } from './supabase';
import { deleteR2Object, signR2Url, uploadToR2 } from './r2';
import {
  clearDriveOAuthSession,
  driveMaterialLinks,
  ensureDriveFolder,
  finishDriveOAuth,
  loadDriveConnection,
  saveDriveConnection,
  saveDriveMaterialLink,
  startDriveOAuth,
  uploadFileToDrive,
  type DriveConnection,
} from './googleDrive';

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

function studyDeleteKey(kind: 'sources' | 'questions' | 'subjects'): string | null {
  const accountId = loadSession()?.user?.id;
  return accountId ? `${STUDY_DELETE_KEY}.${kind}.${accountId}` : null;
}

function readStudyDeletes(kind: 'sources' | 'questions' | 'subjects'): string[] {
  const key = studyDeleteKey(kind);
  if (!key) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function writeStudyDeletes(kind: 'sources' | 'questions' | 'subjects', ids: string[]): void {
  const key = studyDeleteKey(kind);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify([...new Set(ids)]));
  } catch {
    // The local library is already updated; sync retries on the next write.
  }
}

export function pendingStudyDeletes(): { sourceIds: string[]; questionIds: string[]; subjectIds: string[] } {
  return {
    sourceIds: readStudyDeletes('sources'),
    questionIds: readStudyDeletes('questions'),
    subjectIds: readStudyDeletes('subjects'),
  };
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

export function queueSubjectDelete(subjectId: string): void {
  if (!subjectId) return;
  writeStudyDeletes('subjects', [...readStudyDeletes('subjects'), subjectId]);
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
  const { sourceIds, questionIds, subjectIds } = pendingStudyDeletes();
  if (!sourceIds.length && !questionIds.length && !subjectIds.length) return;
  const { client, ownerId } = await studyClient();
  const rows = [
    ...sourceIds.map((target_id) => ({ owner_id: ownerId, kind: 'sources', target_id })),
    ...questionIds.map((target_id) => ({ owner_id: ownerId, kind: 'questions', target_id })),
    ...subjectIds.map((target_id) => ({ owner_id: ownerId, kind: 'subjects', target_id })),
  ];
  await client.from('study_deletions').upsert(rows, { onConflict: 'owner_id,kind,target_id' });
  if (sourceIds.length) {
    await client.from('study_questions').delete().in('source_id', sourceIds);
  }
  if (questionIds.length) {
    await client.from('study_questions').delete().in('id', questionIds);
  }
  if (subjectIds.length) {
    await client.from('study_questions').delete().in('subject_id', subjectIds);
    await client.from('study_subjects').delete().in('id', subjectIds);
  }
  writeStudyDeletes('sources', []);
  writeStudyDeletes('questions', []);
  writeStudyDeletes('subjects', []);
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
  subjectIds: string[];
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
  const r2 = await signR2Url(bucket, path);
  if (r2) return r2;
  const { data } = await client.storage.from(bucket).createSignedUrl(path, 60 * 60);
  return data?.signedUrl || '';
}

export async function pushSubjects(subjects: Subject[]): Promise<void> {
  const deleted = new Set(pendingStudyDeletes().subjectIds);
  const live = subjects.filter((subject) => !deleted.has(subject.id));
  if (!live.length) return;
  const { client, ownerId } = await studyClient();
  for (let offset = 0; offset < live.length; offset += 100) {
    const rows = live.slice(offset, offset + 100).map((subject) => ({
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
  const deleted = new Set(pendingStudyDeletes().subjectIds);
  return (data || []).map((row) => row.payload as Subject).filter((subject) => subject && !deleted.has(subject.id));
}

export async function pullQuestions(): Promise<Question[]> {
  const { client, ownerId } = await studyClient();
  const { data, error } = await client
    .from('study_questions')
    .select('payload')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  const { sourceIds, questionIds, subjectIds } = pendingStudyDeletes();
  const deletedSources = new Set(sourceIds);
  const deletedQuestions = new Set(questionIds);
  const deletedSubjects = new Set(subjectIds);
  return (data || [])
    .map((row) => row.payload as Question)
    .filter(
      (question) =>
        question?.id &&
        !deletedQuestions.has(question.id) &&
        !deletedSubjects.has(question.subjectId) &&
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
  let storedInR2 = false;
  try {
    await uploadToR2(file, 'study-materials', path);
    storedInR2 = true;
  } catch {
    const { error: uploadError } = await client.storage.from('study-materials').upload(path, file, {
      contentType: file.type || 'application/octet-stream',
      upsert: false,
    });
    if (uploadError) throw new Error(uploadError.message);
  }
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
    if (storedInR2) await deleteR2Object('study-materials', path);
    else await client.storage.from('study-materials').remove([path]);
    throw new Error(error.message);
  }
  return materialFromRow(data, await signedMaterial(client, data));
}

let r2MigrationInFlight: Promise<{ migrated: number; skipped: number; failed: number }> | null = null;

export function migrateFilesToR2(): Promise<{ migrated: number; skipped: number; failed: number }> {
  if (!r2MigrationInFlight) {
    r2MigrationInFlight = runR2Migration().finally(() => {
      r2MigrationInFlight = null;
    });
  }
  return r2MigrationInFlight;
}

async function runR2Migration(): Promise<{ migrated: number; skipped: number; failed: number }> {
  const { client, ownerId } = await studyClient();
  const jobs = new Map<string, { bucket: string; path: string; name: string; mime: string }>();
  const { data: materials } = await client
    .from('study_materials')
    .select('*')
    .eq('owner_id', ownerId);
  for (const row of materials || []) {
    const bucket = String(row.bucket || 'study-materials');
    const path = String(row.path || '');
    if (!path) continue;
    jobs.set(`${bucket}/${path}`, {
      bucket,
      path,
      name: String(row.original_name || 'study-material'),
      mime: String(row.mime || 'application/octet-stream'),
    });
  }
  const { data: files } = await client.from('files').select('*').eq('owner_id', ownerId);
  for (const row of files || []) {
    const bucket = String(row.bucket || '');
    const path = String(row.path || '');
    if (!path) continue;
    jobs.set(`${bucket}/${path}`, {
      bucket,
      path,
      name: String(row.original_name || 'file'),
      mime: String(row.mime || 'application/octet-stream'),
    });
  }

  let migrated = 0;
  let skipped = 0;
  let failed = 0;
  for (const job of jobs.values()) {
    if (!['study-materials', 'chat-files', 'story-media'].includes(job.bucket)) {
      skipped += 1;
      continue;
    }
    if (await signR2Url(job.bucket, job.path)) {
      skipped += 1;
      continue;
    }
    const { data: signed } = await client.storage.from(job.bucket).createSignedUrl(job.path, 10 * 60);
    if (!signed?.signedUrl) {
      failed += 1;
      continue;
    }
    try {
      const response = await fetch(signed.signedUrl);
      if (!response.ok) throw new Error(`Download failed (${response.status}).`);
      const blob = await response.blob();
      const file = new File([blob], job.name, { type: job.mime || blob.type || 'application/octet-stream' });
      await uploadToR2(file, job.bucket, job.path);
      try {
        await client.storage.from(job.bucket).remove([job.path]);
      } catch {
        // The R2 copy is live; an old Supabase object can be cleaned up later.
      }
      migrated += 1;
    } catch {
      failed += 1;
    }
  }
  return { migrated, skipped, failed };
}

export async function maybeMigrateFilesToR2(): Promise<void> {
  const accountId = loadSession()?.user?.id;
  if (!accountId || !navigator.onLine) return;
  const key = `skyprep.r2-migrated.v1.${accountId}`;
  try {
    if (localStorage.getItem(key)) return;
  } catch {
    return;
  }
  try {
    await migrateFilesToR2();
  } catch {
    // Keep the marker unset so the next visit retries.
    return;
  }
  try {
    localStorage.setItem(key, new Date().toISOString());
  } catch {
    // Storage can be unavailable in private windows; the next visit simply retries.
  }
}

export async function listMaterials(): Promise<CloudMaterial[]> {
  const { client, ownerId } = await studyClient();
  const { data, error } = await client
    .from('study_materials')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  const links = driveMaterialLinks();
  return Promise.all(
    (data || []).map(async (row) => {
      const material = materialFromRow(row, await signedMaterial(client, row));
      const link = links[material.id];
      return link ? { ...material, driveUrl: link.url, driveSyncedAt: link.syncedAt } : material;
    })
  );
}

export async function pullStudyDeletions(): Promise<StudyDeletions> {
  const { client, ownerId } = await studyClient();
  const { data, error } = await client.from('study_deletions').select('kind, target_id').eq('owner_id', ownerId);
  if (error) throw new Error(error.message);
  const sourceIds: string[] = [];
  const questionIds: string[] = [];
  const subjectIds: string[] = [];
  for (const row of data || []) {
    if (row.kind === 'sources') sourceIds.push(row.target_id);
    if (row.kind === 'questions') questionIds.push(row.target_id);
    if (row.kind === 'subjects') subjectIds.push(row.target_id);
  }
  return { sourceIds, questionIds, subjectIds };
}

function requireDriveConnection(): DriveConnection {
  const connection = loadDriveConnection();
  if (!connection) throw new Error('Connect Google Drive first.');
  return connection;
}

export async function connectGoogleDrive(): Promise<DriveConnection> {
  const oauth = await finishDriveOAuth();
  if (!oauth) {
    const returning =
      window.location.search.includes('code=') ||
      window.location.search.includes('error=') ||
      window.location.hash.includes('code=') ||
      window.location.hash.includes('error=') ||
      window.location.hash.includes('oauth=1');
    if (returning) {
      const params = new URLSearchParams(window.location.search);
      const detail = params.get('error_description') || params.get('error');
      throw new Error(detail || 'Google sign-in was cancelled. Try connecting again.');
    }
    await startDriveOAuth();
    throw new Error('Redirecting to Google…');
  }
  const connection: DriveConnection = {
    accessToken: oauth.accessToken,
    expiresAt: oauth.expiresAt,
    account: oauth.account,
  };
  await ensureDriveFolder(connection);
  saveDriveConnection(connection);
  await clearDriveOAuthSession();
  return connection;
}

export async function getDriveStatus(): Promise<DriveStatus> {
  const connection = loadDriveConnection();
  if (!connection) return { connected: false };
  return {
    connected: true,
    account: connection.account,
    folder: connection.folder,
  };
}

export async function getDriveConnectUrl(native = false): Promise<{ url: string; redirectUri: string }> {
  if (typeof window === 'undefined') throw new Error('Google Drive needs a browser.');
  const base = `${window.location.origin}${window.location.pathname}`;
  return {
    url: `${base}#/drive-connect${native ? '?native=1' : ''}`,
    redirectUri: base,
  };
}

async function uploadMaterialToDrive(
  connection: DriveConnection,
  material: CloudMaterial
): Promise<CloudMaterial> {
  if (!material.url) throw new Error('This file has no download link yet.');
  const response = await fetch(material.url);
  if (!response.ok) throw new Error(`Could not read ${material.name} from the cloud locker.`);
  const blob = await response.blob();
  const folder = await ensureDriveFolder(connection);
  const file = await uploadFileToDrive(connection, folder.id, material.name, material.mime, blob);
  const url = file.webViewLink || '';
  saveDriveMaterialLink(material.id, url);
  return { ...material, driveUrl: url, driveSyncedAt: new Date().toISOString() };
}

export async function syncMaterialToDrive(id: string): Promise<CloudMaterial> {
  const connection = requireDriveConnection();
  const materials = await listMaterials();
  const material = materials.find((item) => item.id === id);
  if (!material) throw new Error('That file is no longer in the cloud locker.');
  return uploadMaterialToDrive(connection, material);
}

export async function backupMaterialsToDrive(): Promise<{ total: number; synced: number; failed: number }> {
  const connection = requireDriveConnection();
  const materials = await listMaterials();
  let synced = 0;
  let failed = 0;
  for (const material of materials) {
    if (material.driveUrl) continue;
    try {
      await uploadMaterialToDrive(connection, material);
      synced += 1;
    } catch {
      failed += 1;
    }
  }
  return { total: materials.length, synced, failed };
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
