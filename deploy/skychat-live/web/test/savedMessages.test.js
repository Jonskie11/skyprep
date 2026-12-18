import assert from 'node:assert/strict';
import test from 'node:test';
import { missingSavedIds, removeSavedId, savedMessagesFor, toggleSavedId } from '../src/savedMessages.js';

test('toggles a saved message on and off', () => {
  assert.deepEqual(toggleSavedId([], 'm1'), ['m1']);
  assert.deepEqual(toggleSavedId(['m1'], 'm1'), []);
});

test('removes one saved message without touching the others', () => {
  assert.deepEqual(removeSavedId(['m1', 'm2', 'm3'], 'm2'), ['m1', 'm3']);
});

test('keeps saved ids that are no longer in the loaded conversation', () => {
  const messages = [{ id: 'm1' }, { id: 'm2' }];
  assert.deepEqual(savedMessagesFor(['m2', 'missing'], messages), [{ id: 'm2' }]);
  assert.deepEqual(missingSavedIds(['m2', 'missing'], messages), ['missing']);
});
