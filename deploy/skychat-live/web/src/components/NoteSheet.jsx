import { useEffect, useState } from 'react';
import { LoaderCircle, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { api, formatTime } from '../api.js';
import { Avatar } from './Avatar.jsx';

const NOTE_REACTIONS = ['❤️', '🙏', '😂', '😮', '🔥', '✨'];

export function NoteSheet({ userId, onClose, onToast }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reactionBusy, setReactionBusy] = useState('');
  const [reply, setReply] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api(`/api/users/${userId}/profile`)
      .then((result) => {
        if (cancelled) return;
        const next = result.profile || result.user || null;
        setProfile(next);
        if (next && !next.note) setError('This note is no longer available.');
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load this note.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [userId]);

  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  const react = async (emoji) => {
    if (!profile || reactionBusy) return;
    setReactionBusy(emoji);
    setError('');
    try {
      const result = await api(`/api/users/${profile.id}/note/reactions`, {
        method: 'POST',
        body: { emoji },
      });
      setProfile((current) => ({ ...current, noteReactions: result.reactions || [] }));
    } catch (err) {
      setError(err.message || 'Could not save that reaction.');
    } finally {
      setReactionBusy('');
    }
  };

  const sendReply = async () => {
    if (!profile || !reply.trim() || replyBusy) return;
    setReplyBusy(true);
    setError('');
    try {
      const result = await api(`/api/users/${profile.id}/note/replies`, {
        method: 'POST',
        body: { body: reply.trim() },
      });
      setProfile((current) => ({
        ...current,
        noteReplies: [...(current.noteReplies || []), result.reply].filter(Boolean),
      }));
      setReply('');
      onToast?.('Reply sent.');
    } catch (err) {
      setError(err.message || 'Could not send that reply.');
    } finally {
      setReplyBusy(false);
    }
  };

  const note = profile?.note || '';
  const hoursLeft = profile?.noteExpiresAt
    ? Math.max(1, Math.ceil((new Date(profile.noteExpiresAt).getTime() - Date.now()) / 3600000))
    : 24;

  return (
    <div className="modal-scrim note-sheet-scrim" onMouseDown={onClose}>
      <section className="note-sheet" onMouseDown={(event) => event.stopPropagation()} aria-label="Profile note">
        <button type="button" className="note-sheet-close" onClick={onClose} aria-label="Close note">
          <X size={17} />
        </button>
        {loading ? (
          <div className="center-pad"><LoaderCircle size={24} className="spin" /></div>
        ) : (
          <>
            <div className="note-sheet-head">
              <Avatar user={profile || { name: 'Study buddy' }} size={48} />
              <div>
                <span className="eyebrow">{profile?.name?.split(' ')[0] || 'Study buddy'}'s note</span>
                <h2>Leave a little encouragement</h2>
                <p><MessageCircle size={11} /> Disappears in {hoursLeft}h</p>
              </div>
            </div>

            {note && (
              <div className="profile-note-card note-sheet-card">
                <Sparkles size={16} />
                <p>{note}</p>
              </div>
            )}

            {profile?.noteReactions?.length > 0 && (
              <div className="profile-note-reactions note-sheet-reactions" aria-label="Note reactions">
                {profile.noteReactions.map((reaction) => (
                  <span key={reaction.emoji} className={reaction.mine ? 'mine' : ''}>
                    {reaction.emoji} {reaction.count}
                  </span>
                ))}
              </div>
            )}

            {note && (
              <>
                <div className="profile-note-react-row note-sheet-react-row">
                  <span className="tiny muted">React</span>
                  {NOTE_REACTIONS.map((emoji) => {
                    const mine = profile?.noteReactions?.find((item) => item.emoji === emoji)?.mine;
                    return (
                      <button
                        type="button"
                        key={emoji}
                        className={mine ? 'active' : ''}
                        disabled={Boolean(reactionBusy)}
                        onClick={() => void react(emoji)}
                      >
                        {reactionBusy === emoji ? <LoaderCircle size={13} className="spin" /> : emoji}
                      </button>
                    );
                  })}
                </div>

                {profile?.noteReplies?.length > 0 && (
                  <div className="profile-note-replies note-sheet-replies">
                    {profile.noteReplies.map((item) => (
                      <div key={item.id} className={item.mine ? 'mine' : ''}>
                        <strong>{item.mine ? 'You' : item.author?.name || 'Study buddy'}</strong>
                        <p>{item.body}</p>
                        <small>{formatTime(item.createdAt)}</small>
                      </div>
                    ))}
                  </div>
                )}

                <div className="profile-note-reply note-sheet-reply">
                  <input
                    className="input"
                    value={reply}
                    onChange={(event) => setReply(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        void sendReply();
                      }
                    }}
                    maxLength={400}
                    placeholder="Reply to this note…"
                  />
                  <button type="button" className="btn btn-primary" onClick={() => void sendReply()} disabled={replyBusy || !reply.trim()}>
                    {replyBusy ? <LoaderCircle size={14} className="spin" /> : <Send size={14} />}
                  </button>
                </div>
              </>
            )}

            {error && <div className="profile-error">{error}</div>}
          </>
        )}
      </section>
    </div>
  );
}
