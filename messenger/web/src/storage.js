function createMemoryStorage() {
  const memory = new Map();
  return {
    getItem: (key) => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: (key) => memory.delete(key),
    clear: () => memory.clear(),
    key: (index) => Array.from(memory.keys())[index] ?? null,
    get length() {
      return memory.size;
    },
  };
}

function pickStorage(kind) {
  try {
    const candidate = window[kind];
    const probe = '__skychat_storage_probe__';
    candidate.setItem(probe, '1');
    candidate.removeItem(probe);
    return candidate;
  } catch {
    return createMemoryStorage();
  }
}

export const storage = typeof window === 'undefined' ? createMemoryStorage() : pickStorage('localStorage');
export const session = typeof window === 'undefined' ? createMemoryStorage() : pickStorage('sessionStorage');


const parentOrigin = (() => {
  if (typeof window === 'undefined') return '*';
  try {
    const params = new URLSearchParams(window.location.search);
    const parent = params.get('parent');
    if (parent) return parent;
    return new URL(document.referrer).origin;
  } catch {
    return '*';
  }
})();

const embedded = typeof window !== 'undefined' && window.parent !== window;
const pendingParent = new Map();
let parentRequestId = 0;

if (typeof window !== 'undefined') {
  window.addEventListener('message', (event) => {
    if (parentOrigin !== '*' && event.origin !== parentOrigin) return;
    const data = event.data;
    if (data?.type !== 'skychat:storage:result' || !pendingParent.has(data.requestId)) return;
    const resolve = pendingParent.get(data.requestId);
    pendingParent.delete(data.requestId);
    resolve(data.value ?? null);
  });
}

function requestParent(action, key, value) {
  if (!embedded) return Promise.resolve(null);
  const requestId = `skystore-${Date.now()}-${++parentRequestId}`;
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      pendingParent.delete(requestId);
      resolve(null);
    }, 2500);
    pendingParent.set(requestId, (result) => {
      window.clearTimeout(timer);
      resolve(result);
    });
    window.parent.postMessage({ type: `skychat:storage:${action}`, key, value, requestId }, parentOrigin);
  });
}

export const parentStorage = {
  getItem: (key) => requestParent('get', key),
  setItem: (key, value) => requestParent('set', key, value),
  removeItem: (key) => requestParent('remove', key),
};
