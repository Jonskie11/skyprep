import { describe, expect, it } from 'vitest';
import { youtubeEmbedUrl, youtubeThumbnail, youtubeVideoId, youtubeWatchUrl } from './youtube';

describe('YouTube links', () => {
  it('extracts the video id from common link formats', () => {
    expect(youtubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=10')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('rejects non-YouTube text and builds safe player links', () => {
    expect(youtubeVideoId('not a link')).toBe('');
    expect(youtubeVideoId('https://vimeo.com/123456')).toBe('');
    expect(youtubeWatchUrl('abc123')).toBe('https://www.youtube.com/watch?v=abc123');
    expect(youtubeEmbedUrl('abc123')).toContain('youtube-nocookie.com/embed/abc123');
    expect(youtubeThumbnail('abc123')).toContain('/vi/abc123/');
  });
});
