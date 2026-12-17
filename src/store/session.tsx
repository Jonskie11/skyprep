import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { StudySession } from '../types';
import { currentAccountId } from '../lib/skychat';

const STORAGE_KEY = 'skyprep.activeSession.v1';
const PROGRESS_KEY = 'skyprep.sessionProgress.v1';

function storageKey(): string {
  return `${STORAGE_KEY}.${currentAccountId()}`;
}

interface SessionContextValue {
  session: StudySession | null;
  startSession: (session: StudySession) => void;
  clearSession: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

function readStored(): StudySession | null {
  try {
    const raw = sessionStorage.getItem(storageKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudySession;
    if (!parsed?.questionIds?.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StudySession | null>(readStored);

  const startSession = useCallback((next: StudySession) => {
    setSession(next);
    try {
      sessionStorage.setItem(storageKey(), JSON.stringify(next));
    } catch {
      // ignore storage limits
    }
  }, []);

  const clearSession = useCallback(() => {
    setSession(null);
    try {
      sessionStorage.removeItem(storageKey());
      sessionStorage.removeItem(`${PROGRESS_KEY}.${currentAccountId()}`);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo(() => ({ session, startSession, clearSession }), [session, startSession, clearSession]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
