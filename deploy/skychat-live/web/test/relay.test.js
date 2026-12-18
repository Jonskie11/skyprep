import assert from 'node:assert/strict';
import test from 'node:test';
import { relayUrlFor, trustedRelayUrl } from '../src/relay.js';

test('builds one stable Jitsi room from the conversation and call ids', () => {
  assert.equal(
    relayUrlFor('abc-123', 'call-456'),
    'https://meet.jit.si/SkyPrepCall-abc123-call456',
  );
  assert.equal(relayUrlFor('abc-123'), 'https://meet.jit.si/SkyPrepCall-abc123');
});

test('rejects empty or untrusted relay URLs', () => {
  assert.equal(relayUrlFor('', 'call'), '');
  assert.equal(trustedRelayUrl(''), '');
  assert.equal(trustedRelayUrl('http://meet.jit.si/SkyPrepCall-a'), '');
  assert.equal(trustedRelayUrl('https://evil.example/SkyPrepCall-a'), '');
  assert.equal(trustedRelayUrl('https://meet.jit.si/SkyPrepCall-a?x=1'), '');
  assert.equal(
    trustedRelayUrl(relayUrlFor('abc-123', 'call-456')),
    'https://meet.jit.si/SkyPrepCall-abc123-call456',
  );
});

test('strips characters that could break out of the room path', () => {
  assert.equal(
    relayUrlFor('room/../admin', 'call?x=1'),
    'https://meet.jit.si/SkyPrepCall-roomadmin-callx1',
  );
});
