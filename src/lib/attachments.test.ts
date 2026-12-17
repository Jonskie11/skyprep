import { describe, expect, it } from 'vitest';
import { attachmentFromFile, isImageAttachmentFile } from './attachments';

describe('AI attachments', () => {
  it('extracts readable text from a document locally', async () => {
    const attachment = await attachmentFromFile(new File(['Classical conditioning pairs a stimulus with a response.'], 'notes.txt', { type: 'text/plain' }));
    expect(attachment.kind).toBe('document');
    expect(attachment.name).toBe('notes.txt');
    expect(attachment.text).toContain('Classical conditioning');
    expect(attachment.dataUrl).toBeUndefined();
  });

  it('detects common image extensions', () => {
    expect(isImageAttachmentFile(new File(['x'], 'screenshot.PNG', { type: '' }))).toBe(true);
    expect(isImageAttachmentFile(new File(['x'], 'notes.pdf', { type: 'application/pdf' }))).toBe(false);
  });
});
