import test from 'node:test';
import assert from 'node:assert/strict';
import { isActiveNow, presenceLabel } from '../src/presence.js';

test('presence is active within the heartbeat window', () => {
  assert.equal(isActiveNow(new Date(Date.now() - 10_000).toISOString()), true);
  assert.equal(presenceLabel(new Date(Date.now() - 10_000).toISOString()), 'Active now');
});

test('presence shows a relative last-seen time when offline', () => {
  assert.equal(isActiveNow(new Date(Date.now() - 95_000).toISOString()), false);
  assert.equal(presenceLabel(new Date(Date.now() - 95_000).toISOString()), 'Active 1 minute ago');
});

test('presence falls back to Offline without a timestamp', () => {
  assert.equal(isActiveNow(null), false);
  assert.equal(presenceLabel(null), 'Offline');
});
