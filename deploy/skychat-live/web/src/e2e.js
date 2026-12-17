import { storage } from './storage.js';
import { api } from './api.js';

const DB_NAME = 'skychat-e2e';
const STORE = 'identity';
const keyCache = new Map();
const conversationCache = new Map();
const registered = new Set();

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readIdentity(userId) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(userId);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}

async function writeIdentity(userId, record) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, 'readwrite').objectStore(STORE).put(record, userId);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function toBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64(value) {
  const padded = String(value || '').replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(String(value || '').length / 4) * 4, '=');
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export async function ensureIdentity(userId) {
  if (!globalThis.crypto?.subtle) throw new Error('This device does not support end-to-end encryption.');
  let record = await readIdentity(userId);
  if (!record?.privateKey || !record?.publicJwk) {
    const pair = await crypto.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveKey', 'deriveBits']
    );
    record = {
      privateKey: pair.privateKey,
      publicJwk: await crypto.subtle.exportKey('jwk', pair.publicKey),
      createdAt: new Date().toISOString(),
    };
    await writeIdentity(userId, record);
  }
  if (!registered.has(userId)) {
    await api('/api/keys', { method: 'PUT', body: { publicKey: record.publicJwk } });
    registered.add(userId);
  }
  return record;
}

async function peerKey(peerId) {
  if (keyCache.has(peerId)) return keyCache.get(peerId);
  const result = await api(`/api/users/${peerId}/key`);
  keyCache.set(peerId, result.publicKey);
  return result.publicKey;
}

async function conversationKey(conversationId, peerId, userId) {
  const cacheKey = `${conversationId}:${peerId}:${userId}`;
  if (conversationCache.has(cacheKey)) return conversationCache.get(cacheKey);
  const identity = await ensureIdentity(userId);
  const publicJwk = await peerKey(peerId);
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    await crypto.subtle.exportKey('jwk', identity.privateKey),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );
  const publicKey = await crypto.subtle.importKey(
    'jwk',
    publicJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  const base = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: encoder.encode('skychat-e2e-v1'),
      info: encoder.encode(conversationId),
    },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  conversationCache.set(cacheKey, key);
  return key;
}

export function isEnvelope(value) {
  return Boolean(value && typeof value === 'object' && value.v === 1 && value.iv && value.data);
}

export async function encryptPayload(conversation, payload, userId) {
  if (!conversation?.peer?.id) throw new Error('Open the chat before sending.');
  const key = await conversationKey(conversation.id, conversation.peer.id, userId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(JSON.stringify(payload))
  );
  return {
    body: JSON.stringify({ v: 1, alg: 'A256GCM', iv: toBase64(iv), data: toBase64(new Uint8Array(encrypted)) }),
    kind: 'encrypted',
    meta: { encrypted: true },
  };
}

export async function decryptPayload(conversation, envelope, userId) {
  if (!isEnvelope(envelope)) throw new Error('Not an encrypted message.');
  const key = await conversationKey(conversation.id, conversation.peer.id, userId);
  const clear = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(envelope.iv) },
    key,
    fromBase64(envelope.data)
  );
  return JSON.parse(decoder.decode(clear));
}

export async function decryptMessage(conversation, message, userId) {
  if (!message?.encrypted) return message;
  try {
    const payload = await decryptPayload(conversation, JSON.parse(message.body || '{}'), userId);
    let replyTo = message.replyTo;
    if (replyTo?.encrypted) {
      try {
        const quoted = await decryptPayload(conversation, JSON.parse(replyTo.body || '{}'), userId);
        replyTo = {
          ...replyTo,
          body: quoted.body || '',
          kind: quoted.kind || 'text',
          meta: quoted.meta || {},
          encrypted: true,
        };
      } catch {
        replyTo = { ...replyTo, body: 'Encrypted reply', encrypted: true };
      }
    }
    return {
      ...message,
      body: payload.body || '',
      kind: payload.kind || 'text',
      meta: { ...message.meta, ...(payload.meta || {}) },
      replyTo,
      encrypted: true,
      decrypted: true,
    };
  } catch {
    return {
      ...message,
      body: 'This encrypted message could not be opened on this device.',
      kind: 'text',
      meta: {},
      encrypted: true,
      decrypted: false,
    };
  }
}

export async function decryptConversation(conversation, userId) {
  if (!conversation?.lastMessage?.encrypted) return conversation;
  return {
    ...conversation,
    lastMessage: await decryptMessage(conversation, conversation.lastMessage, userId),
  };
}

export async function encryptFile(file, conversation, userId) {
  const key = await conversationKey(conversation.id, conversation.peer.id, userId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await file.arrayBuffer();
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return {
    blob: new Blob([encrypted], { type: 'application/octet-stream' }),
    iv: toBase64(iv),
    name: file.name,
    mime: file.type || 'application/octet-stream',
  };
}

export async function decryptFile(file, conversation, userId, iv) {
  const key = await conversationKey(conversation.id, conversation.peer.id, userId);
  const response = await fetch(file.url, { headers: { Authorization: `Bearer ${storage.getItem('skychat.token') || ''}` } });
  if (!response.ok) throw new Error('The attachment could not be downloaded.');
  const bytes = await response.arrayBuffer();
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(iv) }, key, bytes);
  return new Blob([clear], { type: file.mime || 'application/octet-stream' });
}
