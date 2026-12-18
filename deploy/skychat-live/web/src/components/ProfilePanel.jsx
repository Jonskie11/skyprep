import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  GraduationCap,
  ImagePlus,
  LoaderCircle,
  Lock,
  Mail,
  MessageCircle,
  Save,
  School,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { api, formatTime } from '../api.js';
import { Avatar } from './Avatar.jsx';
import { preparePhoto } from './ChatBackground.jsx';

const NOTE_REACTIONS = ['❤️', '🙏', '😂', '😮', '🔥', '✨'];

export function NoteCloud({ note, onClick, label = 'Profile note' }) {
  if (!note) return null;
  const preview = note.length > 24 ? `${note.slice(0, 24)}…` : note;
  if (onClick) {
    return (
      <button
        type="button"
        className="profile-note-cloud"
        onClick={(event) => {
          event.stopPropagation();
          onClick();
        }}
        title={note}
        aria-label={`${label}: ${note}`}
      >
        <Sparkles size={9} />
        <span>{preview}</span>
      </button>
    );
  }
  return (
    <span className="profile-note-cloud" title={note}>
      <Sparkles size={9} />
      <span>{preview}</span>
    </span>
  );
}

export function ProfilePanel({ userId, me, onClose, onOpenChat, onUserChange, onToast }) {
  const isMe = userId === me.id;
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [reactionBusy, setReactionBusy] = useState('');
  const [reply, setReply] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const coverRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    (async () => {
      try {
        const result = await api(`/api/users/${userId}/profile`);
        if (cancelled) return;
        const next = result.profile || result.user || null;
        setProfile(next);
        if (next) {
          setForm({
            coverUrl: next.coverUrl || '',
            bio: next.bio || '',
            school: next.school || '',
            course: next.course || '',
            note: next.note || '',
            notePrivacy: next.notePrivacy || 'buddies',
            showEmail: next.showEmail !== false,
            showBio: next.showBio !== false,
            showSchool: next.showSchool !== false,
            showCourse: next.showCourse !== false,
          });
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not load this profile.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isMe, userId]);

  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  const field = (key) => ({
    value: form?.[key] || '',
    onChange: (event) => {
      setNotice('');
      setForm((current) => ({ ...current, [key]: event.target.value }));
    },
  });

  const toggle = (key) => ({
    checked: Boolean(form?.[key]),
    onChange: (event) => {
      setNotice('');
      setForm((current) => ({ ...current, [key]: event.target.checked }));
    },
  });

  const uploadCover = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Choose an image for the cover.');
      return;
    }
    setCoverBusy(true);
    setError('');
    try {
      const coverUrl = await preparePhoto(file);
      setForm((current) => ({ ...current, coverUrl }));
    } catch (err) {
      setError(err.message || 'That cover photo could not be prepared.');
    } finally {
      setCoverBusy(false);
    }
  };

  const saveProfile = async () => {
    if (!isMe || !form || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await api('/api/me', {
        method: 'PATCH',
        body: {
          coverUrl: form.coverUrl,
          bio: form.bio,
          school: form.school,
          course: form.course,
          note: form.note,
          notePrivacy: form.notePrivacy,
          showEmail: form.showEmail,
          showBio: form.showBio,
          showSchool: form.showSchool,
          showCourse: form.showCourse,
        },
      });
      setProfile((current) => ({ ...current, ...result.user }));
      onUserChange?.(result.user);
      setNotice('Profile saved.');
      onToast?.('Profile saved.');
    } catch (err) {
      setError(err.message || 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  const reactToNote = async (emoji) => {
    if (!profile || isMe || reactionBusy) return;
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
    if (!profile || isMe || !reply.trim() || replyBusy) return;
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
    } catch (err) {
      setError(err.message || 'Could not send that reply.');
    } finally {
      setReplyBusy(false);
    }
  };

  const cover = isMe ? form?.coverUrl : profile?.coverUrl;
  const note = isMe ? form?.note : profile?.note;
  const displayProfile = profile || { name: 'Study buddy', avatarUrl: '' };

  return (
    <div className="modal-scrim profile-scrim" onMouseDown={onClose}>
      <section className="profile-panel" onMouseDown={(event) => event.stopPropagation()} aria-label="Profile">
        <div
          className={`profile-cover ${cover ? 'has-photo' : ''}`}
          style={cover ? { backgroundImage: `url(${cover})` } : undefined}
        >
          {isMe && (
            <>
              <input
                ref={coverRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  void uploadCover(file);
                }}
              />
              <button
                type="button"
                className="profile-cover-edit"
                onClick={() => coverRef.current?.click()}
                disabled={coverBusy}
              >
                {coverBusy ? <LoaderCircle size={14} className="spin" /> : <ImagePlus size={14} />}
                {coverBusy ? 'Preparing…' : cover ? 'Change cover' : 'Add cover photo'}
              </button>
              {cover && (
                <button
                  type="button"
                  className="profile-cover-remove"
                  onClick={() => setForm((current) => ({ ...current, coverUrl: '' }))}
                  aria-label="Remove cover photo"
                >
                  <X size={14} />
                </button>
              )}
            </>
          )}
          <button type="button" className="profile-close" onClick={onClose} aria-label="Close profile">
            <X size={17} />
          </button>
        </div>

        <div className="profile-panel-scroll">
          {loading ? (
            <div className="center-pad"><LoaderCircle size={22} className="spin" /></div>
          ) : error && !profile ? (
            <div className="profile-error">{error}</div>
          ) : (
            <>
              <div className="profile-identity">
                <span className="profile-avatar-wrap">
                  <Avatar user={displayProfile} size={86} />
                  <NoteCloud note={note} />
                </span>
                <div className="profile-identity-copy">
                  <div className="profile-name-row">
                    <h2>{displayProfile.name || (isMe ? 'Your profile' : 'Study buddy')}</h2>
                    {isMe && <span className="profile-own-badge">You</span>}
                  </div>
                  {isMe ? (
                    <p className="profile-hint">This is how your study buddies see you. Choose exactly what they can see below.</p>
                  ) : (
                    <div className="profile-detail-list">
                      {displayProfile.email && <span><Mail size={13} /> {displayProfile.email}</span>}
                      {displayProfile.school && <span><School size={13} /> {displayProfile.school}</span>}
                      {displayProfile.course && <span><BookOpen size={13} /> {displayProfile.course}</span>}
                    </div>
                  )}
                </div>
              </div>

              {error && <div className="profile-error">{error}</div>}
              {notice && <div className="profile-saved"><Check size={14} /> {notice}</div>}

              {isMe ? (
                <>
                  <div className="profile-section">
                    <span className="eyebrow">About you</span>
                    <label className="label" htmlFor="profile-bio">Bio</label>
                    <textarea id="profile-bio" className="input profile-textarea" maxLength={400} placeholder="A little about you and your board exam journey…" {...field('bio')} />
                    <div className="profile-two-col">
                      <label className="label">School
                        <input className="input" maxLength={80} placeholder="School or university" {...field('school')} />
                      </label>
                      <label className="label">Course
                        <input className="input" maxLength={80} placeholder="Course or program" {...field('course')} />
                      </label>
                    </div>
                  </div>

                  <div className="profile-section">
                    <span className="eyebrow">Your note</span>
                    <div className="profile-note-editor">
                      <textarea className="input profile-textarea" maxLength={160} placeholder="A short note for your study buddies…" {...field('note')} />
                      <label className="label" htmlFor="profile-note-privacy">Who can see your note?</label>
                      <select
                        id="profile-note-privacy"
                        className="input"
                        value={form?.notePrivacy || 'buddies'}
                        onChange={(event) => setForm((current) => ({ ...current, notePrivacy: event.target.value }))}
                      >
                        <option value="buddies">Study buddies can see and react</option>
                        <option value="private">Only me</option>
                      </select>
                      <p className="profile-hint">Your note appears as a little cloud on your profile picture.</p>
                    </div>
                  </div>

                  <div className="profile-section">
                    <span className="eyebrow">What study buddies can see</span>
                    <div className="profile-privacy-grid">
                      <label className="profile-toggle"><input type="checkbox" {...toggle('showEmail')} /> Email</label>
                      <label className="profile-toggle"><input type="checkbox" {...toggle('showBio')} /> Bio</label>
                      <label className="profile-toggle"><input type="checkbox" {...toggle('showSchool')} /> School</label>
                      <label className="profile-toggle"><input type="checkbox" {...toggle('showCourse')} /> Course</label>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {displayProfile.bio && (
                    <div className="profile-section">
                      <span className="eyebrow">About</span>
                      <p className="profile-bio">{displayProfile.bio}</p>
                    </div>
                  )}
                  {(displayProfile.school || displayProfile.course) && (
                    <div className="profile-section">
                      <span className="eyebrow">Study</span>
                      <div className="profile-fact-grid">
                        {displayProfile.school && <span><School size={14} /><strong>{displayProfile.school}</strong><small>School</small></span>}
                        {displayProfile.course && <span><GraduationCap size={14} /><strong>{displayProfile.course}</strong><small>Course</small></span>}
                      </div>
                    </div>
                  )}
                  {!displayProfile.bio && !displayProfile.school && !displayProfile.course && !displayProfile.email && (
                    <div className="profile-section profile-empty">
                      <Lock size={18} />
                      <p>This study buddy keeps most profile details private.</p>
                    </div>
                  )}
                </>
              )}

              <div className="profile-section profile-note-section">
                <span className="eyebrow">Profile note</span>
                {note ? (
                  <>
                    <div className="profile-note-card">
                      <Sparkles size={15} />
                      <p>{note}</p>
                      {isMe && (
                        <span className={`profile-note-privacy ${form?.notePrivacy === 'private' ? 'private' : ''}`}>
                          {form?.notePrivacy === 'private' ? <><Lock size={10} /> Only me</> : <><MessageCircle size={10} /> Study buddies</>}
                        </span>
                      )}
                    </div>
                    {profile?.noteReactions?.length > 0 && (
                      <div className="profile-note-reactions" aria-label="Note reactions">
                        {profile.noteReactions.map((reaction) => (
                          <span key={reaction.emoji} className={reaction.mine ? 'mine' : ''}>
                            {reaction.emoji} {reaction.count}
                          </span>
                        ))}
                      </div>
                    )}
                    {!isMe && (
                      <div className="profile-note-react-row">
                        <span className="tiny muted">React</span>
                        {NOTE_REACTIONS.map((emoji) => {
                          const mine = profile?.noteReactions?.find((item) => item.emoji === emoji)?.mine;
                          return (
                            <button
                              type="button"
                              key={emoji}
                              className={mine ? 'active' : ''}
                              disabled={Boolean(reactionBusy)}
                              onClick={() => void reactToNote(emoji)}
                            >
                              {reactionBusy === emoji ? <LoaderCircle size={13} className="spin" /> : emoji}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {profile?.noteReplies?.length > 0 && (
                      <div className="profile-note-replies">
                        {profile.noteReplies.map((item) => (
                          <div key={item.id} className={item.mine ? 'mine' : ''}>
                            <strong>{item.mine ? 'You' : item.author?.name || 'Study buddy'}</strong>
                            <p>{item.body}</p>
                            <small>{formatTime(item.createdAt)}</small>
                          </div>
                        ))}
                      </div>
                    )}
                    {!isMe && (
                      <div className="profile-note-reply">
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
                    )}
                  </>
                ) : (
                  <p className="profile-hint">{isMe ? 'Add a note above to share a little thought with your study buddies.' : 'No note shared right now.'}</p>
                )}
              </div>

              <div className="profile-panel-foot">
                {isMe ? (
                  <button type="button" className="btn btn-primary" onClick={() => void saveProfile()} disabled={saving || !form}>
                    {saving ? <LoaderCircle size={15} className="spin" /> : <Save size={15} />}
                    {saving ? 'Saving…' : 'Save profile'}
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary" onClick={() => onOpenChat?.(displayProfile.id)}>
                    <MessageCircle size={15} /> Message {displayProfile.name?.split(' ')[0] || 'study buddy'}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
