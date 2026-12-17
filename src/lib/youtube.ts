export function youtubeVideoId(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (/(^|\.)youtu\.be$/i.test(parsed.hostname)) return parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    if (/(^|\.)youtube\.com$/i.test(parsed.hostname)) {
      if (parsed.pathname === '/watch') return parsed.searchParams.get('v') ?? '';
      const match = parsed.pathname.match(/\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{6,})/);
      return match?.[1] ?? '';
    }
  } catch {
    return /^[A-Za-z0-9_-]{6,}$/.test(trimmed) ? trimmed : '';
  }
  return '';
}

export function youtubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function youtubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1`;
}

export function youtubeThumbnail(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export interface YouTubeMeta {
  title: string;
  channel: string;
  thumbnail: string;
}

export async function fetchYouTubeMeta(videoId: string): Promise<YouTubeMeta | null> {
  try {
    const response = await fetch(
      `https://noembed.com/embed?url=${encodeURIComponent(youtubeWatchUrl(videoId))}`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
      error?: string;
    };
    if (data.error) return null;
    return {
      title: String(data.title || '').trim(),
      channel: String(data.author_name || '').trim(),
      thumbnail: String(data.thumbnail_url || youtubeThumbnail(videoId)),
    };
  } catch {
    return null;
  }
}
