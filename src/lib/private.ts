import type { PrivateAlert } from '../types';
import { hashString } from './utils';

export const PIN_PATTERN = /^\d{4}$/;

const encoder = new TextEncoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

export function makePinSalt(): string {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return bytesToBase64(bytes);
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  if (!PIN_PATTERN.test(pin)) throw new Error('Use exactly four digits.');
  if (globalThis.crypto?.subtle) {
    const key = await globalThis.crypto.subtle.importKey(
      'raw',
      encoder.encode(pin),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await globalThis.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: base64ToBytes(salt).buffer as ArrayBuffer, iterations: 120_000, hash: 'SHA-256' },
      key,
      256
    );
    return bytesToBase64(new Uint8Array(bits));
  }
  return `fallback:${hashString(`${salt}:${pin}`)}`;
}

export async function verifyPin(pin: string, salt: string, expected: string): Promise<boolean> {
  if (!PIN_PATTERN.test(pin) || !salt || !expected) return false;
  const actual = await hashPin(pin, salt);
  return actual === expected;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function cleanDate(value: unknown, index: number): string {
  const raw = String(value ?? '').trim();
  const parsed = raw ? new Date(raw) : null;
  if (parsed && !Number.isNaN(parsed.getTime())) return parsed.toISOString();
  return new Date(Date.now() + index).toISOString();
}

export function parseRelayAlerts(payload: unknown): PrivateAlert[] {
  const root = asRecord(payload);
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(root?.messages)
      ? root.messages
      : root?.message
        ? [root.message]
        : root?.alert
          ? [root.alert]
          : root
            ? [root]
            : [];
  const now = Date.now();
  return list.flatMap((item, index) => {
    const record = asRecord(item);
    if (!record) return [];
    const from = String(record.from ?? record.sender ?? record.name ?? 'Messenger').trim();
    const text = String(record.text ?? record.message ?? record.body ?? record.preview ?? '').trim();
    const id = String(record.id ?? record.messageId ?? record.key ?? '').trim() || `relay-${now}-${index}`;
    return [
      {
        id,
        from: from || 'Messenger',
        text: text || 'A new message arrived.',
        receivedAt: cleanDate(record.receivedAt ?? record.timestamp ?? record.date ?? record.time, index),
        read: false,
      },
    ];
  });
}

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestPrivateNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported';
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  return Notification.requestPermission();
}

export function showPrivateNotification(count = 1): void {
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  const body =
    count === 1
      ? 'A new Messenger message arrived. Open SkyPrep and enter your PIN to view it.'
      : `${count} new Messenger messages arrived. Open SkyPrep and enter your PIN to view them.`;
  try {
    new Notification('SkyPrep private alert', {
      body,
      icon: './icons/icon-192.png',
      tag: 'skyprep-private-alert',
      silent: false,
    });
  } catch {
    // Some browsers only allow notifications from a service worker.
  }
}

export function playBellTone(): void {
  if (typeof window === 'undefined') return;
  const AudioCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return;
  try {
    const context = new AudioCtor();
    if (context.state === 'suspended') void context.resume();
    const start = context.currentTime;
    const master = context.createGain();
    master.gain.setValueAtTime(0.0001, start);
    master.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
    master.gain.exponentialRampToValueAtTime(0.0001, start + 1.25);
    master.connect(context.destination);
    [880, 1320, 1760].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      const at = start + index * 0.025;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.16 / (index + 1), at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
      oscillator.connect(gain).connect(master);
      oscillator.start(at);
      oscillator.stop(at + 1.2);
    });
    window.setTimeout(() => void context.close().catch(() => undefined), 1500);
  } catch {
    // Audio can be blocked until the page has had a user gesture.
  }
  navigator.vibrate?.([120, 60, 120]);
}
