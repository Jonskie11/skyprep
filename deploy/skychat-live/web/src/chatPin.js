import { parentStorage, storage } from './storage.js';

const PIN_PREFIX = 'skychat.pin.v1.';
const DEVICE_PREFIX = 'skychat.device.v1.';
const BIOMETRIC_PREFIX = 'skychat.biometric.v1.';
const ITERATIONS = 120000;
const embedded = typeof window !== 'undefined' && window.parent !== window;

const encoder = new TextEncoder();

function toBase64(bytes) {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

function fromBase64(value) {
  const text = atob(value);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  return bytes;
}

async function readKey(key) {
  if (embedded) {
    const remote = await parentStorage.getItem(key);
    if (remote != null) return remote;
  }
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

async function readKeyValues(key) {
  const values = [];
  if (embedded) {
    const remote = await parentStorage.getItem(key);
    if (remote != null) values.push(remote);
  }
  try {
    const local = storage.getItem(key);
    if (local != null && !values.includes(local)) values.push(local);
  } catch {
    /* memory fallback may be unavailable */
  }
  return values;
}

function parseRecord(raw) {
  try {
    const record = JSON.parse(raw);
    return record && typeof record === 'object' ? record : null;
  } catch {
    return null;
  }
}

function validPinRecords(values) {
  return values.map(parseRecord).filter((record) => record?.salt && record?.hash);
}

function recordScore(record) {
  return Number(record?.updatedAt) || 0;
}

async function writeKey(key, value) {
  if (embedded) await parentStorage.setItem(key, value);
  try {
    storage.setItem(key, value);
  } catch {
    /* memory fallback is enough when browser storage is blocked */
  }
}

async function removeKey(key) {
  if (embedded) await parentStorage.removeItem(key);
  try {
    storage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function keyFor(userId) {
  return `${PIN_PREFIX}${userId}`;
}

async function digest(pin, salt, iterations = ITERATIONS) {
  if (!globalThis.crypto?.subtle) throw new Error('This device cannot protect the PIN.');
  const material = await crypto.subtle.importKey('raw', encoder.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    256
  );
  return toBase64(new Uint8Array(bits));
}

export async function hasPin(userId) {
  try {
    return validPinRecords(await readKeyValues(keyFor(userId))).length > 0;
  } catch {
    return false;
  }
}

function normalizeAnswer(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function createPin(userId, pin, security = null) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await digest(pin, salt);
  const record = { salt: toBase64(salt), hash, iterations: ITERATIONS, updatedAt: Date.now() };
  if (security?.question && security?.answer) {
    const answerSalt = crypto.getRandomValues(new Uint8Array(16));
    record.question = String(security.question).slice(0, 180);
    record.answerSalt = toBase64(answerSalt);
    record.answerIterations = ITERATIONS;
    record.answerHash = await digest(normalizeAnswer(security.answer), answerSalt);
  }
  await writeKey(keyFor(userId), JSON.stringify(record));
}

export async function getSecurityQuestion(userId) {
  try {
    const records = validPinRecords(await readKeyValues(keyFor(userId)))
      .filter((record) => record.question)
      .sort((left, right) => recordScore(right) - recordScore(left));
    return records[0]?.question ? String(records[0].question) : '';
  } catch {
    return '';
  }
}

export async function hasSecurityQuestion(userId) {
  return Boolean(await getSecurityQuestion(userId));
}

export async function verifySecurityAnswer(userId, answer) {
  try {
    const records = validPinRecords(await readKeyValues(keyFor(userId)))
      .filter((record) => record.answerSalt && record.answerHash);
    for (const record of records) {
      const iterations = Number(record.answerIterations || record.iterations) || ITERATIONS;
      const hash = await digest(normalizeAnswer(answer), fromBase64(record.answerSalt), iterations);
      if (hash === record.answerHash) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function setSecurityQuestion(userId, question, answer, pin = '') {
  const records = validPinRecords(await readKeyValues(keyFor(userId)));
  if (!records.length) throw new Error('Create a PIN before adding a recovery question.');
  let record = records.sort((left, right) => recordScore(right) - recordScore(left))[0];
  if (pin) {
    for (const candidate of records) {
      const iterations = Number(candidate.iterations) || ITERATIONS;
      const hash = await digest(pin, fromBase64(candidate.salt), iterations);
      if (hash === candidate.hash) {
        record = candidate;
        break;
      }
    }
  }
  const answerSalt = crypto.getRandomValues(new Uint8Array(16));
  record.question = String(question).slice(0, 180);
  record.answerSalt = toBase64(answerSalt);
  record.answerIterations = ITERATIONS;
  record.answerHash = await digest(normalizeAnswer(answer), answerSalt);
  record.updatedAt = Date.now();
  await writeKey(keyFor(userId), JSON.stringify(record));
}

export async function verifyPin(userId, pin) {
  try {
    const records = validPinRecords(await readKeyValues(keyFor(userId)));
    for (const record of records) {
      const iterations = Number(record.iterations) || ITERATIONS;
      const hash = await digest(pin, fromBase64(record.salt), iterations);
      if (hash === record.hash) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function clearPin(userId) {
  await removeKey(keyFor(userId));
}

function fingerprint() {
  const parts = [
    navigator.userAgent,
    navigator.language,
    navigator.platform,
    screen.width,
    screen.height,
    screen.colorDepth,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    navigator.hardwareConcurrency || 0,
  ].join('|');
  let hash = 2166136261;
  for (let index = 0; index < parts.length; index += 1) {
    hash ^= parts.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

export async function isTrustedDevice(userId) {
  try {
    const raw = await readKey(`${DEVICE_PREFIX}${userId}`);
    if (!raw) return false;
    const record = JSON.parse(raw);
    return record.fingerprint === fingerprint();
  } catch {
    return false;
  }
}

export async function trustDevice(userId) {
  await writeKey(`${DEVICE_PREFIX}${userId}`, JSON.stringify({ fingerprint: fingerprint(), at: Date.now() }));
}

export async function clearTrustedDevice(userId) {
  await removeKey(`${DEVICE_PREFIX}${userId}`);
}


function biometricKey(userId) {
  return `${BIOMETRIC_PREFIX}${userId}`;
}

function toBase64Url(bytes) {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value) {
  const padded = String(value).replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(String(value).length / 4) * 4, '=');
  return fromBase64(padded);
}

const biometricPending = new Map();
let biometricRequestId = 0;

if (embedded) {
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent) return;
    const data = event.data;
    if (data?.type !== 'skychat:biometric:result' || !biometricPending.has(data.requestId)) return;
    const entry = biometricPending.get(data.requestId);
    biometricPending.delete(data.requestId);
    window.clearTimeout(entry.timer);
    entry.resolve(data);
  });
}

function requestNativeBiometric(action, timeout = 15_000) {
  if (!embedded) return Promise.reject(new Error('Native biometric unlock is not available here.'));
  const requestId = `skybio-${Date.now()}-${++biometricRequestId}`;
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      biometricPending.delete(requestId);
      reject(new Error('The device did not answer the fingerprint or phone screen-lock request.'));
    }, timeout);
    biometricPending.set(requestId, { resolve, timer });
    window.parent.postMessage({ type: `skychat:biometric:${action}`, requestId }, '*');
  });
}

async function nativeBiometricAvailable() {
  if (!embedded) return false;
  try {
    const result = await requestNativeBiometric('available', 10_000);
    return Boolean(result?.available);
  } catch {
    return false;
  }
}

export function biometricSupported() {
  return Boolean(
    typeof window !== 'undefined' &&
      globalThis.PublicKeyCredential &&
      navigator.credentials
  );
}

export async function canUseBiometrics() {
  if (biometricSupported() && typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
    try {
      if (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()) return true;
    } catch {
      // Fall through to the native bridge used by the Android app.
    }
  }
  return nativeBiometricAvailable();
}

export async function hasBiometric(userId) {
  try {
    const raw = await readKey(biometricKey(userId));
    const record = raw ? JSON.parse(raw) : null;
    return Boolean(record?.id || (record?.native && embedded));
  } catch {
    return false;
  }
}

export async function registerBiometric(user) {
  if (await nativeBiometricAvailable()) {
    const result = await requestNativeBiometric('verify', 90_000);
    if (!result?.ok) throw new Error(result?.error || 'Fingerprint or phone screen-lock check failed.');
    await writeKey(biometricKey(user.id), JSON.stringify({ native: true, at: Date.now() }));
    return 'native';
  }
  if (!biometricSupported()) throw new Error('This browser does not support fingerprint or phone screen-lock unlock.');
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'SkyChat', id: window.location.hostname },
      user: {
        id: encoder.encode(String(user.id)),
        name: user.email || String(user.id),
        displayName: user.name || 'SkyChat user',
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60_000,
      attestation: 'none',
    },
  });
  if (!credential) throw new Error('This device did not create a biometric credential.');
  const id = credential.id || toBase64Url(new Uint8Array(credential.rawId));
  await writeKey(biometricKey(user.id), JSON.stringify({ id, at: Date.now() }));
  return id;
}

export async function verifyBiometric(userId) {
  const raw = await readKey(biometricKey(userId));
  const record = raw ? JSON.parse(raw) : null;
  if (!record) throw new Error('Fingerprint or phone screen-lock unlock is not set up.');
  if (record.native) {
    const result = await requestNativeBiometric('verify', 90_000);
    if (!result?.ok) throw new Error(result?.error || 'Fingerprint or phone screen-lock check failed.');
    return true;
  }
  if (!record.id) throw new Error('Fingerprint or phone screen-lock unlock is not set up.');
  if (!biometricSupported()) throw new Error('This browser does not support fingerprint or phone screen-lock unlock.');
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      rpId: window.location.hostname,
      allowCredentials: [{ type: 'public-key', id: fromBase64Url(record.id) }],
      userVerification: 'required',
      timeout: 60_000,
    },
  });
  return Boolean(assertion);
}

export async function clearBiometric(userId) {
  await removeKey(biometricKey(userId));
}
