import assert from 'node:assert/strict';
import test from 'node:test';
import { MESSAGE_EDIT_WINDOW_MS, canEditMessage, messageEditRemaining } from '../src/messageEdit.js';

const now = Date.parse('2026-12-18T12:00:00.000Z');
const message = {
  senderId: 'me',
  kind: 'text',
  encrypted: false,
  createdAt: new Date(now - 60_000).toISOString(),
};

test('allows the sender to edit a text message inside ten minutes', () => {
  assert.equal(canEditMessage(message, 'me', now), true);
  assert.equal(messageEditRemaining(message, 'me', now), MESSAGE_EDIT_WINDOW_MS - 60_000);
});

test('rejects another user, non-text, encrypted, and expired messages', () => {
  assert.equal(canEditMessage(message, 'someone-else', now), false);
  assert.equal(canEditMessage({ ...message, kind: 'devotion' }, 'me', now), false);
  assert.equal(canEditMessage({ ...message, encrypted: true }, 'me', now), false);
  assert.equal(canEditMessage({ ...message, createdAt: new Date(now - MESSAGE_EDIT_WINDOW_MS).toISOString() }, 'me', now), false);
});
