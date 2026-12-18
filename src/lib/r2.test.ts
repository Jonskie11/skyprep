import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => ({
  getSession: vi.fn(async () => ({ access_token: 'test-token' })),
}));

import { clearR2UrlCache, deleteR2Object, signR2Url, uploadToR2 } from './r2';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  clearR2UrlCache();
  vi.stubGlobal('fetch', fetchMock);
});

describe('R2 uploads', () => {
  it('uploads a file with the bucket and path headers', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const file = new File(['notes'], 'notes.txt', { type: 'text/plain' });

    await uploadToR2(file, 'study-materials', 'user-1/source-1/notes.txt');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/storage/upload');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer test-token');
    expect(init.headers['X-Skyprep-Bucket']).toBe('study-materials');
    expect(init.headers['X-Skyprep-Path']).toBe('user-1/source-1/notes.txt');
    expect(init.headers['X-Skyprep-Type']).toBe('text/plain');
    expect(init.body).toBe(file);
  });

  it('returns a signed URL and reuses the cached value', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ url: 'https://files.example/one' }), { status: 200 }));

    await expect(signR2Url('chat-files', 'conversation-1/message-1/photo.jpg')).resolves.toBe('https://files.example/one');
    await expect(signR2Url('chat-files', 'conversation-1/message-1/photo.jpg')).resolves.toBe('https://files.example/one');

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back when R2 does not have the object', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'not_in_r2' }), { status: 404 }));

    await expect(signR2Url('study-materials', 'user-1/source-1/old.pdf')).resolves.toBeNull();
  });

  it('sends a delete request for the object', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    await deleteR2Object('story-media', 'user-1/story-1/photo.jpg');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/storage/delete');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ bucket: 'story-media', path: 'user-1/story-1/photo.jpg' });
  });
});
