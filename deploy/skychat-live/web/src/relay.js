export const RELAY_ORIGIN = 'https://meet.jit.si';

export function relayUrlFor(conversationId, callId = '') {
  const conversation = String(conversationId || '').replace(/[^a-zA-Z0-9]/g, '');
  const call = String(callId || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 48);
  if (!conversation) return '';
  return `${RELAY_ORIGIN}/SkyPrepCall-${conversation}${call ? `-${call}` : ''}`;
}

export function trustedRelayUrl(value) {
  const url = String(value || '');
  return /^https:\/\/meet\.jit\.si\/[A-Za-z0-9_-]+$/.test(url) ? url : '';
}
