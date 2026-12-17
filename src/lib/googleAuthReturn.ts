const RETURN_KEY = 'skyprep.google.return';
const RETURN_AT_KEY = 'skyprep.google.return.at';
const NATIVE_KEY = 'skyprep.google.native';
const NATIVE_AT_KEY = 'skyprep.google.native.at';
const TTL = 15 * 60 * 1000;

function read(key: string): string {
  try {
    return sessionStorage.getItem(key) || localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function write(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
    localStorage.setItem(key, value);
  } catch {
    // Storage can be disabled; the query string still carries the value.
  }
}

function remove(key: string) {
  try {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  } catch {
    // Ignore storage failures.
  }
}

function fresh(value: string, at: string): string {
  const savedAt = Number(at);
  if (!value || !savedAt || Date.now() - savedAt > TTL) return '';
  return value;
}

export function rememberGoogleReturn(value: string) {
  if (!value) return;
  write(RETURN_KEY, value);
  write(RETURN_AT_KEY, String(Date.now()));
}

export function storedGoogleReturn(): string {
  const value = fresh(read(RETURN_KEY), read(RETURN_AT_KEY));
  if (!value) {
    remove(RETURN_KEY);
    remove(RETURN_AT_KEY);
  }
  return value;
}

export function rememberGoogleNative() {
  write(NATIVE_KEY, '1');
  write(NATIVE_AT_KEY, String(Date.now()));
}

export function googleNativeRequested(): boolean {
  const value = fresh(read(NATIVE_KEY), read(NATIVE_AT_KEY)) === '1';
  if (!value) {
    remove(NATIVE_KEY);
    remove(NATIVE_AT_KEY);
  }
  return value;
}

export function clearGoogleReturn() {
  remove(RETURN_KEY);
  remove(RETURN_AT_KEY);
  remove(NATIVE_KEY);
  remove(NATIVE_AT_KEY);
}
