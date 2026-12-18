import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Globe2,
  Image,
  LoaderCircle,
  Lock,
  MessageCircle,
  Music2,
  Plus,
  Send,
  SmilePlus,
  Sparkles,
  Trash2,
  Type,
  Users,
  X,
} from 'lucide-react';
import { api, fileUrl, formatTime } from '../api.js';
import { Avatar } from './Avatar.jsx';

const BACKGROUNDS = [
  { id: 'sky', label: 'Sky', css: 'linear-gradient(150deg,#0ea5e9,#075985)' },
  { id: 'dawn', label: 'Dawn', css: 'linear-gradient(150deg,#f0abfc,#7c3aed)' },
  { id: 'mint', label: 'Mint', css: 'linear-gradient(150deg,#2dd4bf,#0f766e)' },
  { id: 'sunset', label: 'Sunset', css: 'linear-gradient(150deg,#fb923c,#be123c)' },
  { id: 'night', label: 'Night', css: 'linear-gradient(150deg,#1e3a8a,#020617)' },
];
const EMOJIS = ['✨', '🌤️', '💙', '🙏', '📚', '☕', '🌷', '🫶'];
const STORY_REACTIONS = ['❤️', '😂', '😮', '😢', '🙏', '🔥'];
const STORY_DURATION = 10;
export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

export function storyIsLive(story, now = Date.now()) {
  const createdAt = new Date(story?.createdAt || 0).getTime();
  return Number.isFinite(createdAt) && createdAt > 0 && now - createdAt < STORY_TTL_MS;
}

function backgroundCss(id) {
  return BACKGROUNDS.find((item) => item.id === id)?.css || BACKGROUNDS[0].css;
}

function normalizeOverlays(story) {
  let list = story?.overlays;
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch { list = []; }
  }
  if (Array.isArray(list) && list.length) {
    return list.slice(0, 20).map((item, index) => ({
      id: String(item?.id || `overlay-${index}`),
      type: ['text', 'link', 'emoji'].includes(item?.type) ? item.type : 'text',
      text: String(item?.text || ''),
      x: Math.min(96, Math.max(4, Number(item?.x) || 50)),
      y: Math.min(94, Math.max(6, Number(item?.y) || 50)),
    })).filter((item) => item.text.trim());
  }
  if ((story?.kind === 'photo' || story?.kind === 'gif') && story?.text) {
    return [{ id: 'legacy-overlay', type: 'text', text: story.text, x: 50, y: 72 }];
  }
  return [];
}

function StoryRichText({ value }) {
  const text = String(value || '');
  return text.split(/(https?:\/\/[^\s]+|@[\w.-]+)/g).map((part, index) => {
    if (/^https?:\/\//i.test(part)) {
      return (
        <a key={`${part}-${index}`} href={part} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
          {part}
        </a>
      );
    }
    if (/^@[\w.-]+/.test(part)) {
      return <span key={`${part}-${index}`} className="story-mention">{part}</span>;
    }
    return part;
  });
}

function StoryOverlay({ item, editable = false, onMove, onRemove }) {
  const dragRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const startDrag = (event) => {
    if (!editable) return;
    if (event.button !== undefined && event.button !== 0) return;
    const rect = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = {
      rect,
      startX: event.clientX,
      startY: event.clientY,
      startLeft: item.x,
      startTop: item.y,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDragging(true);
  };

  const moveDrag = (event) => {
    if (!dragRef.current) return;
    const { rect, startX, startY, startLeft, startTop } = dragRef.current;
    onMove?.({
      ...item,
      x: Math.min(96, Math.max(4, startLeft + ((event.clientX - startX) / rect.width) * 100)),
      y: Math.min(94, Math.max(6, startTop + ((event.clientY - startY) / rect.height) * 100)),
    });
  };

  const endDrag = (event) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    try { event.currentTarget.releasePointerCapture?.(event.pointerId); } catch { /* pointer capture may already be released */ }
  };

  const content = item.type === 'link'
    ? (editable
      ? <span className="story-overlay-link">{item.text}</span>
      : <a href={item.text} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>{item.text}</a>)
    : <span>{item.text}</span>;

  return (
    <div
      className={`story-overlay-item ${item.type} ${editable ? 'editable' : ''} ${dragging ? 'dragging' : ''}`}
      style={{ left: `${item.x}%`, top: `${item.y}%` }}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {content}
      {editable && (
        <button
          type="button"
          className="story-overlay-remove"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => { event.stopPropagation(); onRemove?.(item.id); }}
          aria-label="Remove overlay"
        >
          <X size={11} />
        </button>
      )}
    </div>
  );
}

export function StoryReplyCard({ story, mine, reaction = '' }) {
  if (!story) return null;
  const preview = story.text || story.caption
    || (story.kind === 'photo' ? 'A photo story' : story.kind === 'gif' ? 'A GIF story' : story.kind === 'music' ? 'A music story' : 'A story');
  return (
    <div className={`story-reply-card ${mine ? 'mine' : ''}`}>
      <span className="story-reply-label">
        {reaction ? <><SmilePlus size={12} /> Reacted {reaction} to {mine ? 'a story' : 'your story'}</> : <><MessageCircle size={12} /> Replied to a story</>}
      </span>
      <strong>{story.owner?.name || 'A study buddy'}</strong>
      <p>{preview}</p>
    </div>
  );
}

export function StoriesRail({ stories, user, loading, note, noteExpiresAt, onAdd, onOpen, onNote }) {
  const groups = new Map();
  for (const story of stories) {
    if (!storyIsLive(story)) continue;
    if (!groups.has(story.owner.id)) groups.set(story.owner.id, { owner: story.owner, items: [] });
    groups.get(story.owner.id).items.push(story);
  }
  const ordered = [...groups.values()].sort((a, b) => (a.owner.id === user.id ? -1 : b.owner.id === user.id ? 1 : 0));
  const liveNote = note && (!noteExpiresAt || new Date(noteExpiresAt).getTime() > Date.now()) ? note : '';
  const noteHoursLeft = noteExpiresAt
    ? Math.max(1, Math.ceil((new Date(noteExpiresAt).getTime() - Date.now()) / 3600000))
    : 24;
  const notePreview = liveNote.length > 16 ? `${liveNote.slice(0, 16)}…` : liveNote;
  const ownGroup = ordered.find((group) => group.owner.id === user.id);
  const noteButton = (
    <button
      type="button"
      className="story-self-note"
      onClick={onNote}
      title={liveNote ? `${liveNote} · ${noteHoursLeft}h left` : 'Add a note for 24 hours'}
      aria-label={liveNote ? 'Replace your profile note' : 'Add a profile note'}
    >
      <span className="story-self-note-cloud">
        <Sparkles size={10} />
        <strong>{liveNote ? notePreview : 'Add note'}</strong>
      </span>
    </button>
  );
  const yourStoryButton = (
    <button type="button" className="story-bubble mine" onClick={onAdd}>
      <span className="story-ring add-ring"><span className="story-avatar"><Avatar user={user} size={44} /></span><span className="story-plus"><Plus size={12} /></span></span>
      <span className="story-name">Your story</span>
    </button>
  );
  return (
    <div className="stories-rail-wrap">
      <div className="stories-rail">
        {ownGroup ? yourStoryButton : (
          <div className="story-self-wrap">
            {yourStoryButton}
            {noteButton}
          </div>
        )}
        {ordered.map((group) => {
          const viewed = group.owner.id !== user.id && group.items.every((item) => item.viewed);
          const bubble = (
            <button type="button" className="story-bubble" onClick={() => onOpen(group.items, 0)}>
              <span className={`story-ring ${viewed ? 'viewed' : ''}`}>
                <span className="story-avatar"><Avatar user={group.owner} size={44} /></span>
                {viewed && <span className="story-viewed"><Check size={10} /></span>}
              </span>
              <span className="story-name">{group.owner.id === user.id ? 'You' : group.owner.name?.split(' ')[0]}</span>
            </button>
          );
          if (group.owner.id === user.id) {
            return (
              <div className="story-self-wrap" key={group.owner.id}>
                {bubble}
                {noteButton}
              </div>
            );
          }
          return <Fragment key={group.owner.id}>{bubble}</Fragment>;
        })}
        {loading && <span className="story-loading"><LoaderCircle size={15} className="spin" /></span>}
      </div>
      <p className="stories-note">Public to your study buddies, or choose specific people · 24 hours</p>
    </div>
  );
}

export function StoryViewer({
  stories,
  user,
  startIndex = 0,
  onClose,
  onDelete,
  onReply,
  onStartChat,
  onReactionsChange,
  onViewed,
}) {
  const [index, setIndex] = useState(startIndex);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [reply, setReply] = useState('');
  const [replyFocused, setReplyFocused] = useState(false);
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [reactions, setReactions] = useState([]);
  const [reactionBusy, setReactionBusy] = useState('');
  const [insights, setInsights] = useState(null);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [insightsBusy, setInsightsBusy] = useState(false);
  const story = stories[index];
  const audioRef = useRef(null);
  const remainingRef = useRef(STORY_DURATION * 1000);
  const mine = story?.owner?.id === user.id;

  useEffect(() => {
    setReply('');
    setReplyFocused(false);
    setReplyError('');
    setReactions(story?.reactions || []);
    setInsights(null);
    setInsightsOpen(false);
  }, [story?.id, story?.reactions]);

  useEffect(() => {
    if (!story || mine || story.viewed) return undefined;
    api(`/api/stories/${story.id}/view`, { method: 'POST' })
      .then(() => onViewed?.(story.id))
      .catch(() => {});
    return undefined;
  }, [story?.id, story?.viewed, mine, onViewed]);

  useEffect(() => {
    remainingRef.current = STORY_DURATION * 1000;
    setProgress(0);
  }, [story?.id, index]);

  useEffect(() => {
    if (!story || paused || insightsOpen || replyFocused) return undefined;
    const duration = STORY_DURATION * 1000;
    const startedAt = Date.now();
    const startedWith = remainingRef.current;
    const tick = window.setInterval(() => {
      const remaining = Math.max(0, startedWith - (Date.now() - startedAt));
      setProgress(Math.min(100, ((duration - remaining) / duration) * 100));
    }, 100);
    const timer = window.setTimeout(() => {
      if (index < stories.length - 1) setIndex(index + 1);
      else onClose();
    }, startedWith);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(tick);
      remainingRef.current = Math.max(0, startedWith - (Date.now() - startedAt));
    };
  }, [index, paused, story, stories.length, onClose, insightsOpen, replyFocused]);

  const reactionGroups = useMemo(() => {
    const grouped = new Map();
    for (const item of insights?.reactions || []) {
      const current = grouped.get(item.emoji) || { emoji: item.emoji, users: [] };
      current.users.push(item.user);
      grouped.set(item.emoji, current);
    }
    return [...grouped.values()];
  }, [insights]);

  if (!story) return null;
  const next = () => (index < stories.length - 1 ? setIndex(index + 1) : onClose());
  const previous = () => (index > 0 ? setIndex(index - 1) : null);
  const mediaUrl = story.file ? fileUrl(story.file) : '';
  const isGif = story.kind === 'gif';
  const isPhoto = story.kind === 'photo';
  const overlays = normalizeOverlays(story);

  const toggleReaction = async (emoji) => {
    if (reactionBusy) return;
    setReactionBusy(emoji);
    try {
      const result = await api(`/api/stories/${story.id}/reactions`, { method: 'POST', body: { emoji } });
      const nextReactions = result.reactions || [];
      setReactions(nextReactions);
      onReactionsChange?.(story.id, nextReactions);
      if (nextReactions.some((item) => item.mine && item.emoji === emoji)) {
        onStartChat?.(story.owner);
      }
    } catch (err) {
      setReplyError(err.message);
    } finally {
      setReactionBusy('');
    }
  };

  const sendReply = async (event) => {
    event.preventDefault();
    if (!reply.trim() || replyBusy || !onReply) return;
    setReplyBusy(true);
    setReplyError('');
    try {
      await onReply(story, reply.trim());
      setReply('');
      setReplyFocused(false);
    } catch (err) {
      setReplyError(err.message);
    } finally {
      setReplyBusy(false);
    }
  };

  const openInsights = async () => {
    if (!mine || insightsBusy) return;
    setInsightsBusy(true);
    setReplyError('');
    try {
      const result = await api(`/api/stories/${story.id}/insights`);
      setInsights(result);
      setInsightsOpen(true);
    } catch (err) {
      setReplyError(err.message);
    } finally {
      setInsightsBusy(false);
    }
  };

  return (
    <div className="story-viewer" style={{ background: story.kind === 'text' || story.kind === 'emoji' ? backgroundCss(story.background) : '#071b28' }}>
      <div className="story-progress">
        {stories.map((item, itemIndex) => (
          <span
            key={item.id}
            className={itemIndex < index ? 'done' : itemIndex === index ? 'active' : ''}
            role={itemIndex === index ? 'progressbar' : undefined}
            aria-valuemin={itemIndex === index ? 0 : undefined}
            aria-valuemax={itemIndex === index ? 100 : undefined}
            aria-valuenow={itemIndex === index ? Math.round(progress) : undefined}
            aria-label={itemIndex === index ? 'Story progress' : undefined}
          >
            {itemIndex === index && <i style={{ width: `${progress}%` }} />}
          </span>
        ))}
      </div>
      <header className="story-head">
        <Avatar user={story.owner} size={34} />
        <div>
          <strong>{mine ? 'Your story' : story.owner.name}</strong>
          <small>{formatTime(story.createdAt)} · {story.audience === 'selected' ? 'Specific people' : 'Public'}</small>
        </div>
        <button type="button" className="story-close" onClick={onClose} aria-label="Close story"><X size={20} /></button>
      </header>

      <div className="story-stage" onClick={() => setPaused((value) => !value)}>
        {isPhoto && mediaUrl && <img src={mediaUrl} alt={story.caption || 'Story'} className="story-media" />}
        {isGif && (story.gifUrl ? <img src={story.gifUrl} alt={story.caption || 'GIF story'} className="story-media" /> : mediaUrl ? <img src={mediaUrl} alt={story.caption || 'GIF story'} className="story-media" /> : null)}
        {story.kind === 'music' && (
          <div className="story-music">
            <span className="story-music-icon"><Music2 size={44} /></span>
            <strong>{story.musicTitle || 'A song for you'}</strong>
            <small>Tap play and breathe for a moment.</small>
            {(story.musicUrl || mediaUrl) && (
              <audio ref={audioRef} src={story.musicUrl || mediaUrl} controls autoPlay onPlay={() => setPaused(true)} onPause={() => setPaused(false)} />
            )}
          </div>
        )}
        {(story.kind === 'text' || story.kind === 'emoji') && (
          <div className="story-text">
            <Sparkles size={22} />
            <p><StoryRichText value={story.text} /></p>
          </div>
        )}
        {(isPhoto || isGif) && overlays.map((item) => <StoryOverlay key={item.id} item={item} />)}
        {story.caption && <div className="story-caption"><StoryRichText value={story.caption} /></div>}
      </div>

      <button type="button" className="story-nav prev" onClick={previous} disabled={index === 0} aria-label="Previous story"><ChevronLeft size={24} /></button>
      <button type="button" className="story-nav next" onClick={next} aria-label="Next story"><ChevronRight size={24} /></button>

      {!mine && (
        <div className="story-reaction-row">
          {STORY_REACTIONS.map((emoji) => {
            const entry = reactions.find((item) => item.emoji === emoji);
            return (
              <button
                type="button"
                key={emoji}
                className={entry?.mine ? 'active' : ''}
                onClick={() => void toggleReaction(emoji)}
                disabled={Boolean(reactionBusy)}
                aria-label={`React ${emoji}`}
              >
                <span>{emoji}</span>
              </button>
            );
          })}
        </div>
      )}

      {!mine && (
        <form className="story-reply-form" onSubmit={sendReply}>
          <input
            className="input"
            value={reply}
            onChange={(event) => setReply(event.target.value)}
            onFocus={() => setReplyFocused(true)}
            onBlur={() => setReplyFocused(false)}
            placeholder="Reply to this story…"
            maxLength={500}
            aria-label="Reply to story"
          />
          <button type="submit" className="story-reply-send" disabled={!reply.trim() || replyBusy} aria-label="Send story reply">
            {replyBusy ? <LoaderCircle size={17} className="spin" /> : <Send size={17} />}
          </button>
        </form>
      )}
      {replyError && <p className="story-inline-error">{replyError}</p>}

      <footer className="story-foot">
        <span>{index + 1} of {stories.length}</span>
        <div className="story-foot-actions">
          {mine && (
            <button type="button" className="story-action" onClick={() => void openInsights()} disabled={insightsBusy}>
              {insightsBusy ? <LoaderCircle size={15} className="spin" /> : <Eye size={15} />}
              {insights ? `Seen by ${insights.viewers?.length || 0}` : 'Who saw this'}
            </button>
          )}
          {mine && <button type="button" className="story-delete" onClick={() => onDelete(story)}><Trash2 size={15} /> Delete story</button>}
        </div>
      </footer>

      {insightsOpen && (
        <div className="story-insights-scrim" onMouseDown={() => setInsightsOpen(false)}>
          <div className="story-insights card" onMouseDown={(event) => event.stopPropagation()}>
            <div className="story-insights-head">
              <div>
                <span className="eyebrow">Story insights</span>
                <h3>Seen by {insights?.viewers?.length || 0}</h3>
              </div>
              <button type="button" className="icon-btn" onClick={() => setInsightsOpen(false)} aria-label="Close story insights"><X size={18} /></button>
            </div>
            <div className="story-insights-section">
              <h4><Users size={14} /> Viewers</h4>
              {!insights?.viewers?.length && <p className="tiny muted">No one has opened this story yet.</p>}
              <div className="story-people-list">
                {(insights?.viewers || []).map((viewer) => (
                  <button type="button" key={viewer.user.id} className="story-person" onClick={() => onStartChat?.(viewer.user)}>
                    <Avatar user={viewer.user} size={32} />
                    <span><strong>{viewer.user.name || 'Study buddy'}</strong><small>{formatTime(viewer.viewedAt)}</small></span>
                    <MessageCircle size={15} />
                  </button>
                ))}
              </div>
            </div>
            <div className="story-insights-section">
              <h4><SmilePlus size={14} /> Reactions</h4>
              {!reactionGroups.length && <p className="tiny muted">No reactions yet.</p>}
              {reactionGroups.map((group) => (
                <div className="story-reaction-group" key={group.emoji}>
                  <span className="story-reaction-emoji">{group.emoji}</span>
                  <div className="story-people-list">
                    {group.users.map((person) => (
                      <button type="button" key={`${group.emoji}-${person.id}`} className="story-person compact" onClick={() => onStartChat?.(person)}>
                        <Avatar user={person} size={28} />
                        <span><strong>{person.name || 'Study buddy'}</strong></span>
                        <MessageCircle size={14} />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function StoryComposer({ user, buddies = [], initial = null, onClose, onCreated }) {
  const [kind, setKind] = useState(initial?.kind || 'text');
  const [text, setText] = useState(initial?.text || '');
  const [caption, setCaption] = useState(initial?.caption || '');
  const [background, setBackground] = useState(initial?.background || 'sky');
  const [gifUrl, setGifUrl] = useState(initial?.gifUrl || '');
  const [link, setLink] = useState('');
  const [musicUrl, setMusicUrl] = useState(initial?.musicUrl || '');
  const [musicTitle, setMusicTitle] = useState(initial?.musicTitle || '');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [overlays, setOverlays] = useState(() => (Array.isArray(initial?.overlays) ? initial.overlays : []));
  const [overlayText, setOverlayText] = useState('');
  const [overlayLink, setOverlayLink] = useState('');
  const [audience, setAudience] = useState('buddies');
  const [audienceIds, setAudienceIds] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  useEffect(() => {
    if (!file) {
      setPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const storyText = (kind === 'text' || kind === 'emoji')
    ? [text.trim(), link.trim()].filter(Boolean).join('\n')
    : '';

  const addOverlay = (type, value) => {
    const clean = String(value || '').trim();
    if (!clean || overlays.length >= 20) return;
    setOverlays((current) => [...current, {
      id: `ov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      text: clean.slice(0, 300),
      x: 50,
      y: 50,
    }]);
  };

  const updateOverlay = (id, patch) => {
    setOverlays((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeOverlay = (id) => {
    setOverlays((current) => current.filter((item) => item.id !== id));
  };

  const toggleAudience = (id) => {
    setAudienceIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('kind', kind);
      form.append('text', storyText);
      form.append('caption', caption);
      form.append('background', background);
      form.append('gifUrl', gifUrl);
      form.append('musicUrl', musicUrl);
      form.append('musicTitle', musicTitle);
      form.append('audience', audience);
      form.append('audienceIds', JSON.stringify(audience === 'selected' ? audienceIds : []));
      form.append('overlays', JSON.stringify(kind === 'photo' || kind === 'gif' ? overlays : []));
      if (file) form.append('file', file);
      const result = await api('/api/stories', { form });
      onCreated(result.story);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const baseCanSend = kind === 'text' || kind === 'emoji'
    ? Boolean(storyText)
    : kind === 'photo'
      ? Boolean(file)
      : kind === 'gif'
        ? Boolean(gifUrl.trim() || file)
        : Boolean(musicUrl.trim() || file);
  const canSend = baseCanSend && (audience !== 'selected' || audienceIds.length > 0);

  return (
    <div className="modal-scrim" onMouseDown={onClose}>
      <div className="modal story-composer" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <div><span className="eyebrow">Stories</span><h2>Share a moment</h2></div>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <p className="tiny muted">Choose who sees it. Stories disappear after 24 hours.</p>
        <div className="story-kind-tabs">
          <button type="button" className={kind === 'text' ? 'active' : ''} onClick={() => setKind('text')}><Type size={15} /> Text</button>
          <button type="button" className={kind === 'emoji' ? 'active' : ''} onClick={() => setKind('emoji')}><Sparkles size={15} /> Emoji</button>
          <button type="button" className={kind === 'photo' ? 'active' : ''} onClick={() => setKind('photo')}><Image size={15} /> Photo</button>
          <button type="button" className={kind === 'gif' ? 'active' : ''} onClick={() => setKind('gif')}><span className="gif-label">GIF</span></button>
          <button type="button" className={kind === 'music' ? 'active' : ''} onClick={() => setKind('music')}><Music2 size={15} /> Music</button>
        </div>

        <div className="story-preview-box" style={{ background: kind === 'text' || kind === 'emoji' ? backgroundCss(background) : '#e9f7fd' }}>
          {preview && kind !== 'music' && <img src={preview} alt="Story preview" />}
          {kind === 'gif' && gifUrl && <img src={gifUrl} alt="GIF preview" />}
          {(kind === 'text' || kind === 'emoji') && <div className="story-text"><p>{storyText || (kind === 'emoji' ? '✨' : 'What is on your heart today?')}</p></div>}
          {(kind === 'photo' || kind === 'gif') && overlays.map((item) => (
            <StoryOverlay
              key={item.id}
              item={item}
              editable
              onMove={(next) => updateOverlay(item.id, { x: next.x, y: next.y })}
              onRemove={removeOverlay}
            />
          ))}
          {kind === 'photo' && !preview && <span className="story-preview-empty"><Image size={28} /> Choose a photo</span>}
          {kind === 'gif' && !gifUrl && !preview && <span className="story-preview-empty"><span className="gif-label">GIF</span> Paste a GIF link</span>}
          {kind === 'music' && <span className="story-preview-empty"><Music2 size={30} /> {musicTitle || 'Add a song'}</span>}
          {caption && <span className="story-caption"><StoryRichText value={caption} /></span>}
        </div>

        {(kind === 'text' || kind === 'emoji') && (
          <>
            <textarea className="input story-text-input" value={text} onChange={(event) => setText(event.target.value)} placeholder="A thought, a verse, a little win…" maxLength={600} />
            <div className="emoji-row">{EMOJIS.map((emoji) => <button type="button" key={emoji} onClick={() => setText((value) => `${value}${emoji}`)}>{emoji}</button>)}</div>
            <div className="background-picker">{BACKGROUNDS.map((item) => <button type="button" key={item.id} title={item.label} className={background === item.id ? 'active' : ''} style={{ background: item.css }} onClick={() => setBackground(item.id)} />)}</div>
          </>
        )}

        {(kind === 'photo' || kind === 'gif' || kind === 'music') && (
          <label className="btn btn-soft btn-sm story-upload">
            {kind === 'music' ? <Music2 size={15} /> : <Image size={15} />} Upload {kind === 'music' ? 'audio' : 'a file'}
            <input ref={fileRef} type="file" accept={kind === 'music' ? 'audio/*' : 'image/*'} hidden onChange={(event) => setFile(event.target.files?.[0] || null)} />
          </label>
        )}
        {kind === 'gif' && <label className="field"><span className="label">GIF link · Tenor or Giphy</span><input className="input" value={gifUrl} onChange={(event) => setGifUrl(event.target.value)} placeholder="https://media.tenor.com/…gif" /></label>}

        {(kind === 'photo' || kind === 'gif') && (
          <div className="story-overlay-tools">
            <label className="field">
              <span className="label">Add text on the {kind === 'photo' ? 'photo' : 'GIF'}</span>
              <div className="row gap-8">
                <input className="input" value={overlayText} onChange={(event) => setOverlayText(event.target.value)} placeholder="A verse, thought, or note…" maxLength={300} />
                <button type="button" className="btn btn-soft btn-sm" onClick={() => { addOverlay('text', overlayText); setOverlayText(''); }} disabled={!overlayText.trim()}>Add text</button>
              </div>
            </label>
            <label className="field">
              <span className="label">Add a link</span>
              <div className="row gap-8">
                <input className="input" value={overlayLink} onChange={(event) => setOverlayLink(event.target.value)} placeholder="https://…" />
                <button type="button" className="btn btn-soft btn-sm" onClick={() => { addOverlay('link', overlayLink); setOverlayLink(''); }} disabled={!overlayLink.trim()}>Add link</button>
              </div>
            </label>
            <div className="field">
              <span className="label">Add an emoji</span>
              <div className="emoji-row">
                {EMOJIS.map((emoji) => <button type="button" key={emoji} onClick={() => addOverlay('emoji', emoji)}>{emoji}</button>)}
              </div>
            </div>
            {overlays.length > 0 && (
              <div className="story-overlay-list">
                {overlays.map((item) => (
                  <span key={item.id} className={`story-overlay-chip ${item.type}`}>
                    {item.text}
                    <button type="button" onClick={() => removeOverlay(item.id)} aria-label={`Remove ${item.text}`}><X size={11} /></button>
                  </span>
                ))}
              </div>
            )}
            <p className="tiny muted">Drag any text, link, or emoji directly on the preview to place it anywhere.</p>
          </div>
        )}

        {kind === 'music' && (
          <div className="stack-3">
            <label className="field"><span className="label">Song title</span><input className="input" value={musicTitle} onChange={(event) => setMusicTitle(event.target.value)} placeholder="A song that feels like today" /></label>
            <label className="field"><span className="label">Music link · direct MP3 or audio URL</span><input className="input" value={musicUrl} onChange={(event) => setMusicUrl(event.target.value)} placeholder="https://…/song.mp3" /></label>
          </div>
        )}

        <div className="story-privacy">
          <span className="label">Who can see this?</span>
          <div className="story-privacy-options">
            <button type="button" className={`story-privacy-option ${audience === 'buddies' ? 'active' : ''}`} onClick={() => setAudience('buddies')}>
              <Globe2 size={18} />
              <span><strong>Public</strong><small>Everyone you share a chat with</small></span>
              {audience === 'buddies' && <Check size={16} />}
            </button>
            <button type="button" className={`story-privacy-option ${audience === 'selected' ? 'active' : ''}`} onClick={() => setAudience('selected')}>
              <Lock size={18} />
              <span><strong>Specific people</strong><small>Choose exactly who can see it</small></span>
              {audience === 'selected' && <Check size={16} />}
            </button>
          </div>
          {audience === 'selected' && (
            <div className="story-audience-list">
              {!buddies.length && <p className="tiny muted">Add a study buddy first, then choose who can see this story.</p>}
              {buddies.map((buddy) => (
                <label key={buddy.id} className={`story-audience-person ${audienceIds.includes(buddy.id) ? 'selected' : ''}`}>
                  <input type="checkbox" checked={audienceIds.includes(buddy.id)} onChange={() => toggleAudience(buddy.id)} />
                  <Avatar user={buddy} size={28} />
                  <span>{buddy.name || buddy.email || 'Study buddy'}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        <label className="field mt-3"><span className="label">Caption · optional</span><input className="input" value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Add a little context…" maxLength={300} /></label>
        <label className="field">
          <span className="label">Mention a friend · optional</span>
          <select
            className="input story-mention-select"
            value=""
            onChange={(event) => {
              const buddy = buddies.find((item) => item.id === event.target.value);
              if (!buddy) return;
              const raw = String(buddy.name || buddy.email || 'friend').trim();
              const handle = (raw.includes('@') ? raw.split('@')[0] : raw).split(/\s+/)[0].replace(/[^\w.-]/g, '');
              if (!handle) return;
              const token = `@${handle}`;
              const append = (value) => `${value}${value && !/\s$/.test(value) ? ' ' : ''}${token} `;
              if (kind === 'text' || kind === 'emoji') setText(append);
              else setCaption(append);
            }}
          >
            <option value="">{buddies.length ? 'Choose a friend…' : 'No study buddies yet'}</option>
            {buddies.map((buddy) => (
              <option key={buddy.id} value={buddy.id}>{buddy.name || buddy.email || 'Study buddy'}</option>
            ))}
          </select>
        </label>
        {error && <p className="tiny qr-error">{error}</p>}
        <button type="button" className="btn btn-primary btn-wide mt-3" disabled={!canSend || busy} onClick={() => void send()}>
          {busy ? <LoaderCircle size={15} className="spin" /> : <Send size={15} />}
          {audience === 'selected' ? 'Share with specific people' : 'Share publicly'}
        </button>
      </div>
    </div>
  );
}
