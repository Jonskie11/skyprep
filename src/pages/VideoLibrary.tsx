import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Check,
  ExternalLink,
  Film,
  Heart,
  Loader2,
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
  Youtube,
} from 'lucide-react';
import { useApp } from '../store/store';
import { EmptyState, useToast } from '../components/ui';
import { formatDate, uid } from '../lib/utils';
import {
  fetchYouTubeMeta,
  youtubeEmbedUrl,
  youtubeThumbnail,
  youtubeVideoId,
  youtubeWatchUrl,
} from '../lib/youtube';
import type { VideoItem } from '../types';

export function VideoLibrary() {
  const { state, dispatch } = useApp();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const active = state.subjects.filter((subject) => subject.active);
  const [selectedId, setSelectedId] = useState(params.get('v') ?? '');
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [draftUrl, setDraftUrl] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftChannel, setDraftChannel] = useState('');
  const [draftSubject, setDraftSubject] = useState(active[0]?.id ?? '');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  const videos = state.videos ?? [];
  const selected = videos.find((video) => video.id === selectedId) ?? null;

  useEffect(() => {
    if (!selected && videos.length) {
      setSelectedId(videos[0].id);
      setParams((next) => {
        next.set('v', videos[0].id);
        return next;
      }, { replace: true });
    }
  }, [selected, videos, setParams]);

  useEffect(() => {
    setNoteDraft(selected?.notes ?? '');
    setEditingTitle(false);
    setTitleDraft(selected?.title ?? '');
  }, [selected?.id, selected?.notes, selected?.title]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...videos]
      .filter((video) => (subjectFilter === 'all' ? true : video.subjectId === subjectFilter))
      .filter(
        (video) =>
          !q ||
          video.title.toLowerCase().includes(q) ||
          (video.channel ?? '').toLowerCase().includes(q) ||
          (video.notes ?? '').toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (Boolean(a.favorite) !== Boolean(b.favorite)) return a.favorite ? -1 : 1;
        return (b.lastWatchedAt ?? b.createdAt).localeCompare(a.lastWatchedAt ?? a.createdAt);
      });
  }, [videos, query, subjectFilter]);

  const subjectName = (id: string) => state.subjects.find((subject) => subject.id === id)?.name ?? 'General';

  const selectVideo = (video: VideoItem) => {
    setSelectedId(video.id);
    setParams((next) => {
      next.set('v', video.id);
      return next;
    }, { replace: true });
    dispatch({
      type: 'video/update',
      id: video.id,
      patch: {
        lastWatchedAt: new Date().toISOString(),
        watchCount: (video.watchCount ?? 0) + 1,
      },
    });
  };

  const addVideo = async () => {
    const videoId = youtubeVideoId(draftUrl);
    if (!videoId) {
      setError('Paste a valid YouTube link first.');
      return;
    }
    const existing = videos.find((video) => video.videoId === videoId);
    if (existing) {
      selectVideo(existing);
      setError('');
      toast({ title: 'Already in your library', message: 'Opened the saved video instead.', tone: 'good' });
      return;
    }
    if (!draftSubject) {
      setError('Choose a subject first.');
      return;
    }
    setAdding(true);
    setError('');
    try {
      const meta = await fetchYouTubeMeta(videoId);
      const video: VideoItem = {
        id: uid('vid'),
        subjectId: draftSubject,
        videoId,
        url: youtubeWatchUrl(videoId),
        title: draftTitle.trim() || meta?.title || `YouTube video ${videoId}`,
        channel: draftChannel.trim() || meta?.channel || 'YouTube',
        thumbnail: meta?.thumbnail || youtubeThumbnail(videoId),
        notes: '',
        createdAt: new Date().toISOString(),
        watchCount: 0,
      };
      dispatch({ type: 'video/add', video });
      setSelectedId(video.id);
      setParams((next) => {
        next.set('v', video.id);
        return next;
      }, { replace: true });
      setDraftUrl('');
      setDraftTitle('');
      setDraftChannel('');
      toast({ title: 'Video saved', message: 'It is ready to watch in your library.', tone: 'good' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this video.');
    } finally {
      setAdding(false);
    }
  };

  const saveVideoTitle = () => {
    if (!selected) return;
    const next = titleDraft.trim();
    if (!next) {
      setTitleDraft(selected.title);
      setEditingTitle(false);
      return;
    }
    if (next === selected.title) {
      setEditingTitle(false);
      return;
    }
    dispatch({ type: 'video/update', id: selected.id, patch: { title: next } });
    for (const source of state.sources) {
      if (
        source.fileName === selected.url &&
        (source.title === selected.title || source.title.startsWith('YouTube review ·'))
      ) {
        dispatch({ type: 'source/update', id: source.id, patch: { title: next } });
      }
    }
    setEditingTitle(false);
    toast({ title: 'Video renamed', message: `Saved as “${next}”.`, tone: 'good' });
  };

  const removeVideo = (video: VideoItem) => {
    if (!window.confirm(`Remove “${video.title}” from your video library?`)) return;
    dispatch({ type: 'video/delete', id: video.id });
    if (selectedId === video.id) setSelectedId('');
    toast({ title: 'Video removed', message: 'The link was removed from this device.', tone: 'bad' });
  };

  const focusVideoForm = () => {
    const field = document.getElementById('video-url');
    field?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    field?.focus({ preventScroll: true });
  };

  return (
    <div className="page">
      <div className="page-head">
        <div className="titles">
          <div className="eyebrow">Watch &amp; learn</div>
          <h1 className="page-title">Video library</h1>
          <p className="page-sub">
            Keep her favorite review lectures, discussions, and quick explainers in one place. Watch them right here,
            write notes, then turn any video into practice questions.
          </p>
        </div>
        <div className="page-actions">
          <a className="btn btn-ghost" href="https://www.youtube.com" target="_blank" rel="noreferrer">
            <Youtube /> Open YouTube
          </a>
          <Link to="/video" className="btn btn-primary">
            <Sparkles /> Make questions
          </Link>
        </div>
      </div>

      <div className={`video-library-layout ${videos.length ? '' : 'video-empty-layout'}`}>
        <div className="stack stack-4">
          {selected ? (
            <div className="card card-pad stack stack-3 video-player-card">
              <div className="video-embed">
                <iframe
                  src={youtubeEmbedUrl(selected.videoId)}
                  title={selected.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              </div>
              <div className="row between row-wrap gap-12">
                <div className="stack stack-1">
                  <div className="eyebrow">{subjectName(selected.subjectId)}</div>
                  {editingTitle ? (
                    <div className="row row-wrap gap-6" style={{ alignItems: 'center' }}>
                      <input
                        className="input"
                        style={{ minWidth: 220, flex: 1 }}
                        value={titleDraft}
                        autoFocus
                        aria-label="Video title"
                        onChange={(event) => setTitleDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') saveVideoTitle();
                          if (event.key === 'Escape') {
                            setTitleDraft(selected.title);
                            setEditingTitle(false);
                          }
                        }}
                      />
                      <button type="button" className="icon-btn" title="Save title" onClick={saveVideoTitle}>
                        <Check size={17} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Cancel rename"
                        onClick={() => {
                          setTitleDraft(selected.title);
                          setEditingTitle(false);
                        }}
                      >
                        <X size={17} />
                      </button>
                    </div>
                  ) : (
                    <div className="row row-wrap gap-6" style={{ alignItems: 'center' }}>
                      <h2 className="video-player-title">{selected.title}</h2>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Rename video"
                        aria-label="Rename video"
                        onClick={() => {
                          setTitleDraft(selected.title);
                          setEditingTitle(true);
                        }}
                      >
                        <Pencil size={15} />
                      </button>
                    </div>
                  )}
                  <div className="small muted">
                    {selected.channel || 'YouTube'} · added {formatDate(selected.createdAt)}
                    {selected.watchCount ? ` · watched ${selected.watchCount}×` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className={`icon-btn ${selected.favorite ? 'active' : ''}`}
                  title={selected.favorite ? 'Remove from favorites' : 'Add to favorites'}
                  onClick={() =>
                    dispatch({ type: 'video/update', id: selected.id, patch: { favorite: !selected.favorite } })
                  }
                >
                  <Heart size={18} fill={selected.favorite ? 'currentColor' : 'none'} />
                </button>
              </div>
              <div className="row row-wrap gap-8">
                <a className="btn btn-ghost btn-sm" href={youtubeWatchUrl(selected.videoId)} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} /> Open on YouTube
                </a>
                <Link
                  className="btn btn-soft btn-sm"
                  to={`/video?url=${encodeURIComponent(selected.url)}&subject=${encodeURIComponent(selected.subjectId)}`}
                >
                  <Sparkles size={14} /> Generate questions
                </Link>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeVideo(selected)}>
                  <Trash2 size={14} /> Remove
                </button>
              </div>
              <div className="field">
                <label className="label" htmlFor="video-notes"><BookOpen size={13} /> Notes while watching</label>
                <textarea
                  id="video-notes"
                  className="input video-notes"
                  placeholder="Write the key ideas, names, or questions you want to remember…"
                  value={noteDraft}
                  onChange={(event) => setNoteDraft(event.target.value)}
                  onBlur={() => {
                    if (noteDraft !== (selected.notes ?? '')) {
                      dispatch({ type: 'video/update', id: selected.id, patch: { notes: noteDraft } });
                    }
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="card card-pad video-empty-card">
              <EmptyState
                title={videos.length ? 'No video selected' : 'No videos yet'}
                text={
                  videos.length
                    ? 'Choose a saved video above, or add a new YouTube review or lecture.'
                    : 'Save a YouTube review lecture, discussion, or quick explainer. It will play here, and you can turn its transcript into board questions.'
                }
                action={
                  <button type="button" className="btn btn-primary" onClick={focusVideoForm}>
                    <Plus /> {videos.length ? 'Add another video' : 'Add your first video'}
                  </button>
                }
              />
            </div>
          )}

          <div className="card card-pad stack stack-3">
            <div className="row row-wrap gap-12">
              <div className="search flex-1" style={{ minWidth: 220 }}>
                <Search />
                <input
                  className="input"
                  placeholder="Search videos, channels, or notes…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <span className="badge">{videos.length} saved</span>
            </div>
            <div className="row row-wrap gap-6 filter-scroll">
              <button
                type="button"
                className={`chip ${subjectFilter === 'all' ? 'active' : ''}`}
                onClick={() => setSubjectFilter('all')}
              >
                All subjects
              </button>
              {state.subjects
                .filter((subject) => subject.active || videos.some((video) => video.subjectId === subject.id))
                .map((subject) => (
                  <button
                    type="button"
                    key={subject.id}
                    className={`chip ${subjectFilter === subject.id ? 'active' : ''}`}
                    onClick={() => setSubjectFilter(subject.id)}
                  >
                    {subject.name}
                  </button>
                ))}
            </div>
          </div>

          {filtered.length ? (
            <div className="video-grid">
              {filtered.map((video) => (
                <button
                  type="button"
                  key={video.id}
                  className={`video-card ${selectedId === video.id ? 'active' : ''}`}
                  onClick={() => selectVideo(video)}
                >
                  <span className="video-thumb">
                    <img src={video.thumbnail || youtubeThumbnail(video.videoId)} alt="" loading="lazy" />
                    <span className="video-play"><Play size={18} fill="currentColor" /></span>
                  </span>
                  <span className="video-card-body">
                    <span className="video-card-title">{video.title}</span>
                    <span className="video-card-meta">
                      {subjectName(video.subjectId)} · {video.channel || 'YouTube'}
                    </span>
                  </span>
                  {video.favorite && <Heart className="video-favorite" size={14} fill="currentColor" />}
                </button>
              ))}
            </div>
          ) : videos.length ? (
            <div className="card card-pad">
              <EmptyState title="No videos match" text="Try another search or subject filter." />
            </div>
          ) : null}
        </div>

        <aside className="stack stack-4 video-library-aside">
          <div className="card card-pad card-sky stack stack-3">
            <div className="row between">
              <div>
                <div className="eyebrow">Add to library</div>
                <div className="card-title">Save a YouTube video</div>
              </div>
              <Film size={18} style={{ color: 'var(--accent-ink)' }} />
            </div>
            <div className="field">
              <label className="label" htmlFor="video-url">YouTube link</label>
              <input
                id="video-url"
                className="input"
                placeholder="https://www.youtube.com/watch?v=..."
                value={draftUrl}
                onChange={(event) => {
                  setDraftUrl(event.target.value);
                  setError('');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void addVideo();
                }}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="video-subject">Subject</label>
              <select
                id="video-subject"
                className="select"
                value={draftSubject}
                onChange={(event) => setDraftSubject(event.target.value)}
              >
                {active.map((subject) => (
                  <option key={subject.id} value={subject.id}>{subject.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="video-title">Title <span className="muted">(optional)</span></label>
              <input
                id="video-title"
                className="input"
                placeholder="Fetched automatically from YouTube"
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="video-channel">Channel <span className="muted">(optional)</span></label>
              <input
                id="video-channel"
                className="input"
                placeholder="Reviewer, lecturer, or channel"
                value={draftChannel}
                onChange={(event) => setDraftChannel(event.target.value)}
              />
            </div>
            {error && <div className="banner warn">{error}</div>}
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => void addVideo()}
              disabled={adding || !draftUrl.trim() || !draftSubject}
            >
              {adding ? <Loader2 className="spin" /> : <Plus />}
              {adding ? 'Saving…' : 'Add video'}
            </button>
            <span className="tiny muted">Only the link and your notes are stored on this device. Videos stream from YouTube.</span>
          </div>

          <div className="card card-pad stack stack-2 video-tips-card">
            <div className="card-title">Study with videos</div>
            <ul className="stack stack-2 small muted" style={{ lineHeight: 1.55 }}>
              <li>Watch a review lecture and write notes in the panel.</li>
              <li>Use <strong>Generate questions</strong> to turn the transcript into board items.</li>
              <li>Favorite the videos she returns to most.</li>
              <li>Filter by subject when she switches review areas.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
