import { useEffect, useState } from 'react';

const ACTIVE_WINDOW_MS = 90_000;

export function isActiveNow(lastSeenAt) {
  const seen = new Date(lastSeenAt || 0).getTime();
  return Number.isFinite(seen) && seen > 0 && Date.now() - seen < ACTIVE_WINDOW_MS;
}

export function presenceLabel(lastSeenAt) {
  const seen = new Date(lastSeenAt || 0).getTime();
  if (!Number.isFinite(seen) || seen <= 0) return 'Offline';
  if (isActiveNow(lastSeenAt)) return 'Active now';
  const minutes = Math.max(1, Math.floor((Date.now() - seen) / 60_000));
  if (minutes < 60) return `Active ${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Active ${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `Active ${days} day${days === 1 ? '' : 's'} ago`;
  const weeks = Math.floor(days / 7);
  return `Active ${weeks} week${weeks === 1 ? '' : 's'} ago`;
}

export function usePresenceClock(intervalMs = 30_000) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
}
