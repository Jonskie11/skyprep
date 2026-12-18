import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Image,
  LoaderCircle,
  Music2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Type,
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

function backgroundCss(id) {
  return BACKGROUNDS.find((item) => item.id === id)?.css || BACKGROUNDS[0].css;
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

export function StoriesRail({ stories, user, loading, onAdd, onOpen }) {
  const groups = new Map();
  for (const story of stories) {
    if (!groups.has(story.owner.id)) groups.set(story.owner.id, { owner: story.owner, items: [] });
    groups.get(story.owner.id).items.push(story);
  }
  const ordered = [...groups.values()].sort((a, b) => (a.owner.id === user.id ? -1 : b.owner.id === user.id ? 1 : 0));
  return (
    <div className="stories-rail-wrap">
      <div className="stories-rail">
        <button type="button" className="story-bubble mine" onClick={onAdd}>
          <span className="story-ring add-ring"><span className="story-avatar">{user.name?.[0]?.toUpperCase() || '?'}</span><span className="story-plus"><Plus size={12} /></span></span>
          <span className="story-name">Your story</span>
        </button>
        {ordered.map((group) => (
          <button type="button" key={group.owner.id} className="story-bubble" onClick={() => onOpen(group.items, 0)}>
            <span className="story-ring"><span className="story-avatar"><Avatar user={group.owner} size={44} /></span></span>
            <span className="story-name">{group.owner.id === user.id ? 'You' : group.owner.name?.split(' ')[0]}</span>
          </button>
        ))}
        {loading && <span className="story-loading"><LoaderCircle size={15} className="spin" /></span>}
      </div>
      <p className="stories-note">Only your study buddies can see stories · 24 hours</p>
    </div>
  );
}

export function StoryViewer({ stories, user, startIndex = 0, onClose, onDelete }) {
  const [index, setIndex] = useState(startIndex);
  const [paused, setPaused] = useState(false);
  const story = stories[index];
  const audioRef = useRef(null);

  useEffect(() => {
    if (!story || paused || story.kind === 'music') return undefined;
    const timer = window.setTimeout(() => {
      if (index < stories.length - 1) setIndex(index + 1);
      else onClose();
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [index, paused, story, stories.length, onClose]);

  if (!story) return null;
  const next = () => (index < stories.length - 1 ? setIndex(index + 1) : onClose());
  const previous = () => (index > 0 ? setIndex(index - 1) : null);
  const mine = story.owner.id === user.id;
  const mediaUrl = story.file ? fileUrl(story.file) : '';
  const isGif = story.kind === 'gif';
  const isPhoto = story.kind === 'photo';

  return (
    <div className="story-viewer" style={{ background: story.kind === 'text' || story.kind === 'emoji' ? backgroundCss(story.background) : '#071b28' }}>
      <div className="story-progress">
        {stories.map((item, itemIndex) => <span key={item.id} className={itemIndex < index ? 'done' : itemIndex === index ? 'active' : ''} />)}
      </div>
      <header className="story-head">
        <Avatar user={story.owner} size={34} />
        <div>
          <strong>{mine ? 'Your story' : story.owner.name}</strong>
          <small>{formatTime(story.createdAt)} · study buddies only</small>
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
        {(isPhoto || isGif) && story.text && (
          <div className="story-text-overlay"><StoryRichText value={story.text} /></div>
        )}
        {story.caption && <div className="story-caption"><StoryRichText value={story.caption} /></div>}
      </div>

      <button type="button" className="story-nav prev" onClick={previous} disabled={index === 0} aria-label="Previous story"><ChevronLeft size={24} /></button>
      <button type="button" className="story-nav next" onClick={next} aria-label="Next story"><ChevronRight size={24} /></button>
      <footer className="story-foot">
        <span>{index + 1} of {stories.length}</span>
        {mine && <button type="button" className="story-delete" onClick={() => onDelete(story)}><Trash2 size={15} /> Delete story</button>}
      </footer>
    </div>
  );
}

export function StoryComposer({ user, buddies = [], onClose, onCreated }) {
  const [kind, setKind] = useState('text');
  const [text, setText] = useState('');
  const [caption, setCaption] = useState('');
  const [background, setBackground] = useState('sky');
  const [gifUrl, setGifUrl] = useState('');
  const [link, setLink] = useState('');
  const [musicUrl, setMusicUrl] = useState('');
  const [musicTitle, setMusicTitle] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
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

  const storyText = [text.trim(), link.trim()].filter(Boolean).join('\n');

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

  const canSend = kind === 'text' || kind === 'emoji'
    ? Boolean(storyText)
    : kind === 'photo'
      ? Boolean(file)
      : kind === 'gif'
        ? Boolean(gifUrl.trim() || file)
        : Boolean(musicUrl.trim() || file);

  return (
    <div className="modal-scrim" onMouseDown={onClose}>
      <div className="modal story-composer" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <div><span className="eyebrow">Stories</span><h2>Share a moment</h2></div>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <p className="tiny muted">Only your study buddies can see this. It disappears after 24 hours.</p>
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
          {(kind === 'photo' || kind === 'gif') && storyText && <span className="story-text-overlay"><StoryRichText value={storyText} /></span>}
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
          <div className="stack-3">
            <label className="field">
              <span className="label">Text on {kind === 'photo' ? 'photo' : 'GIF'} · optional</span>
              <textarea
                className="input story-text-input"
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Add a thought, a verse, or a little note…"
                maxLength={300}
              />
            </label>
            <div className="emoji-row">
              {EMOJIS.map((emoji) => (
                <button type="button" key={emoji} onClick={() => setText((value) => `${value}${emoji}`)}>{emoji}</button>
              ))}
            </div>
            <label className="field">
              <span className="label">Link · optional</span>
              <input className="input story-link-input" value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://…" />
            </label>
            <label className="field">
              <span className="label">Mention a study buddy</span>
              <select
                className="input story-mention-select"
                value=""
                onChange={(event) => {
                  const buddy = buddies.find((item) => item.id === event.target.value);
                  if (!buddy) return;
                  const handle = String(buddy.name || '').trim().split(/\s+/)[0];
                  if (!handle) return;
                  setText((value) => `${value}${value && !/\s$/.test(value) ? ' ' : ''}@${handle} `);
                }}
              >
                <option value="">{buddies.length ? 'Choose a buddy…' : 'No study buddies yet'}</option>
                {buddies.map((buddy) => (
                  <option key={buddy.id} value={buddy.id}>{buddy.name || buddy.email || 'Study buddy'}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        {kind === 'music' && (
          <div className="stack-3">
            <label className="field"><span className="label">Song title</span><input className="input" value={musicTitle} onChange={(event) => setMusicTitle(event.target.value)} placeholder="A song that feels like today" /></label>
            <label className="field"><span className="label">Music link · direct MP3 or audio URL</span><input className="input" value={musicUrl} onChange={(event) => setMusicUrl(event.target.value)} placeholder="https://…/song.mp3" /></label>
          </div>
        )}
        <label className="field mt-3"><span className="label">Caption · optional</span><input className="input" value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Add a little context…" maxLength={300} /></label>
        {error && <p className="tiny qr-error">{error}</p>}
        <button type="button" className="btn btn-primary btn-wide mt-3" disabled={!canSend || busy} onClick={() => void send()}>
          {busy ? <LoaderCircle size={15} className="spin" /> : <Send size={15} />} Share with study buddies
        </button>
      </div>
    </div>
  );
}
