import { useEffect, useState } from 'react';
import { Cloud, LoaderCircle, Lock, Send, Sparkles, Trash2, X } from 'lucide-react';
import { api } from '../api.js';

export function ProfileNoteComposer({ user, onClose, onSaved, onToast }) {
  const existing = Boolean(user.note);
  const [text, setText] = useState(user.note || '');
  const [privacy, setPrivacy] = useState(user.notePrivacy || 'buddies');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  const save = async (clear = false) => {
    const note = clear ? '' : text.trim();
    if (!clear && !note) {
      setError('Write a little note first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api('/api/me', {
        method: 'PATCH',
        body: { note, notePrivacy: privacy },
      });
      onSaved?.(result.user);
      onToast?.(clear ? 'Note removed.' : 'Note shared. It disappears in 24 hours.');
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save your note.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-scrim note-composer-scrim" onMouseDown={onClose}>
      <section className="note-composer" onMouseDown={(event) => event.stopPropagation()} aria-label="Add a note">
        <button type="button" className="note-composer-close" onClick={onClose} aria-label="Close note">
          <X size={17} />
        </button>
        <div className="note-composer-cloud">
          <Cloud size={34} />
          <strong>{existing ? 'Your note' : 'Add note'}</strong>
        </div>
        <h2>{existing ? 'Replace your note' : 'Leave a little note'}</h2>
        <p className="note-composer-hint">One note at a time. It disappears after 24 hours, and you can replace it whenever you like.</p>
        <textarea
          className="input note-composer-input"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={160}
          placeholder="A thought, a prayer, a little encouragement…"
          autoFocus
        />
        <div className="note-composer-count"><span><Sparkles size={11} /> {text.length}/160</span><span>24h</span></div>
        <label className="label" htmlFor="note-composer-privacy">Who can see this note?</label>
        <select
          id="note-composer-privacy"
          className="input"
          value={privacy}
          onChange={(event) => setPrivacy(event.target.value)}
        >
          <option value="buddies">Study buddies can see and react</option>
          <option value="private">Only me</option>
        </select>
        {error && <div className="profile-error">{error}</div>}
        <div className="note-composer-actions">
          {existing && (
            <button type="button" className="btn btn-ghost note-remove" onClick={() => void save(true)} disabled={busy}>
              <Trash2 size={14} /> Remove
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy || !text.trim()}>
            {busy ? <LoaderCircle size={14} className="spin" /> : <Send size={14} />}
            {busy ? 'Saving…' : existing ? 'Replace note' : 'Add note'}
          </button>
        </div>
        <p className="note-composer-privacy-note"><Lock size={11} /> You choose who sees this note.</p>
      </section>
    </div>
  );
}
