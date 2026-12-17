import { describe, expect, it } from 'vitest';
import { PIN_PATTERN, hashPin, makePinSalt, parseRelayAlerts, verifyPin } from './private';

describe('private Messenger helpers', () => {
  it('accepts only four-digit PINs', () => {
    expect(PIN_PATTERN.test('1234')).toBe(true);
    expect(PIN_PATTERN.test('123')).toBe(false);
    expect(PIN_PATTERN.test('12345')).toBe(false);
    expect(PIN_PATTERN.test('12a4')).toBe(false);
  });

  it('hashes and verifies a PIN without storing it in plain text', async () => {
    const salt = makePinSalt();
    const hash = await hashPin('4821', salt);
    expect(hash).not.toContain('4821');
    await expect(verifyPin('4821', salt, hash)).resolves.toBe(true);
    await expect(verifyPin('0000', salt, hash)).resolves.toBe(false);
  });

  it('parses relay payloads and hides missing text behind a generic message', () => {
    const alerts = parseRelayAlerts({
      messages: [
        { id: '1', from: 'Mama', text: 'See you at 6.', receivedAt: '2026-12-08T10:00:00Z' },
        { id: '2', from: 'Friend' },
      ],
    });
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toMatchObject({ id: '1', from: 'Mama', text: 'See you at 6.', read: false });
    expect(alerts[1].text).toBe('A new message arrived.');
    expect(alerts[1].receivedAt).toMatch(/T/);
  });

  it('accepts a single alert object', () => {
    const alerts = parseRelayAlerts({ id: 'a', sender: 'Work', body: 'Shift moved.' });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ id: 'a', from: 'Work', text: 'Shift moved.' });
  });
});
