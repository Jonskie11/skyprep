import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Pencil, Play, Plus, Trash2, Upload } from 'lucide-react';
import { useApp } from '../store/store';
import { SUBJECT_COLORS, SUBJECT_ICONS } from '../store/seed';
import { subjectStats } from '../lib/stats';
import { queueSubjectDelete } from '../lib/studySync';
import { plural, uid } from '../lib/utils';
import type { Subject } from '../types';
import { EmptyState, Modal, Progress, SubjectGlyph, SubjectIcon, Toggle, useToast } from '../components/ui';

interface SubjectForm {
  name: string;
  icon: string;
  color: string;
  description: string;
}

const emptyForm: SubjectForm = { name: '', icon: 'book', color: '#38bdf8', description: '' };

export function Subjects() {
  const { state, dispatch } = useApp();
  const toast = useToast();
  const stats = subjectStats(state);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Subject | null>(null);
  const [form, setForm] = useState<SubjectForm>(emptyForm);
  const [error, setError] = useState('');
  const [showPaused, setShowPaused] = useState(false);

  const activeCount = state.subjects.filter((s) => s.active).length;
  const pausedCount = state.subjects.length - activeCount;
  const visibleStats = showPaused ? stats : stats.filter(({ subject }) => subject.active);
  const totalQuestions = useMemo(() => state.questions.length, [state.questions]);

  const openCreate = () => {
    setForm(emptyForm);
    setError('');
    setCreating(true);
  };

  const openEdit = (subject: Subject) => {
    setForm({
      name: subject.name,
      icon: subject.icon,
      color: subject.color,
      description: subject.description ?? '',
    });
    setError('');
    setEditing(subject);
  };

  const submit = () => {
    const name = form.name.trim();
    if (!name) {
      setError('Give this subject a name.');
      return;
    }
    const duplicate = state.subjects.some(
      (s) => s.name.toLowerCase() === name.toLowerCase() && s.id !== editing?.id
    );
    if (duplicate) {
      setError('You already have a subject with that name.');
      return;
    }
    if (editing) {
      dispatch({
        type: 'subject/update',
        id: editing.id,
        patch: {
          name,
          icon: form.icon,
          color: form.color,
          description: form.description.trim() || undefined,
        },
      });
      toast({ title: 'Subject updated', tone: 'good' });
      setEditing(null);
    } else {
      const subject: Subject = {
        id: uid('sub'),
        name,
        icon: form.icon,
        color: form.color,
        description: form.description.trim() || undefined,
        active: true,
        createdAt: new Date().toISOString(),
      };
      dispatch({ type: 'subject/add', subject });
      toast({ title: 'Subject added', message: 'Upload notes to start generating questions.', tone: 'good' });
      setCreating(false);
    }
  };

  const formBody = (
    <div className="stack stack-3">
      <div className="field">
        <label className="label" htmlFor="sub-name">Subject name</label>
        <input
          id="sub-name"
          className="input"
          placeholder="e.g. Theories of Personality"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          autoFocus
        />
      </div>
      <div className="field">
        <span className="label">Icon</span>
        <div className="row row-wrap gap-6">
          {SUBJECT_ICONS.map((icon) => (
            <button
              type="button"
              key={icon}
              className={`chip ${form.icon === icon ? 'active' : ''}`}
              style={{ padding: '6px 9px' }}
              onClick={() => setForm({ ...form, icon })}
              aria-label={`Use ${icon} icon`}
              aria-pressed={form.icon === icon}
            >
              <SubjectGlyph icon={icon} size={17} />
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="label">Accent colour</span>
        <div className="row row-wrap gap-8">
          {SUBJECT_COLORS.map((color) => (
            <button
              type="button"
              key={color}
              onClick={() => setForm({ ...form, color })}
              aria-label={`Use colour ${color}`}
              aria-pressed={form.color === color}
              style={{
                width: 30,
                height: 30,
                borderRadius: '50%',
                background: color,
                border: form.color === color ? '3px solid #0b2540' : '2px solid #fff',
                boxShadow: '0 0 0 1px rgba(12,74,110,.15)',
              }}
            />
          ))}
        </div>
      </div>
      <div className="field">
        <label className="label" htmlFor="sub-desc">Description <span className="muted" style={{ fontWeight: 500 }}>(optional)</span></label>
        <textarea
          id="sub-desc"
          className="textarea"
          style={{ minHeight: 70 }}
          placeholder="What does this subject cover?"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </div>
      {error && <div className="error-text">{error}</div>}
    </div>
  );

  return (
    <div className="page">
      <div className="page-head">
        <div className="titles">
          <div className="eyebrow">Subjects</div>
          <h1 className="page-title">Choose what’s in your reviewer</h1>
          <p className="page-sub">
            Only active subjects appear in practice and exams. Switch any subject off when you want to focus
            elsewhere — nothing is deleted.
          </p>
        </div>
        <div className="page-actions">
          <Link to="/upload" className="btn btn-ghost">
            <Upload /> Upload notes
          </Link>
          {pausedCount > 0 && (
            <button type="button" className="btn btn-ghost" onClick={() => setShowPaused((value) => !value)}>
              {showPaused ? 'Hide paused' : `Show paused (${pausedCount})`}
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus /> New subject
          </button>
        </div>
      </div>

      <div className="grid grid-3">
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Subjects</span>
            <span className="stat-value">{state.subjects.length}</span>
            <span className="stat-foot">{activeCount} active in study</span>
          </div>
        </div>
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Questions in pool</span>
            <span className="stat-value">{totalQuestions}</span>
            <span className="stat-foot">across all subjects</span>
          </div>
        </div>
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Sources</span>
            <span className="stat-value">{state.sources.length}</span>
            <span className="stat-foot">notes and question banks</span>
          </div>
        </div>
      </div>

      {state.subjects.length === 0 ? (
        <div className="card card-pad">
          <EmptyState
            title="No subjects yet"
            text="Create a subject for each part of your board exam, then add your notes to it."
            action={
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                <Plus /> Create your first subject
              </button>
            }
          />
        </div>
      ) : visibleStats.length === 0 ? (
        <div className="card card-pad">
          <EmptyState
            title="No active subjects"
            text="Only the subjects you chose are shown. Turn a paused subject back on to review it."
            action={
              <button type="button" className="btn btn-primary" onClick={() => setShowPaused(true)}>
                Show paused subjects
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-auto">
          {visibleStats.map(({ subject, questions, sources, mastery, due, mastered }) => (
            <div
              key={subject.id}
              className="card card-pad subject-card"
              style={{ ['--c' as string]: subject.color, opacity: subject.active ? 1 : 0.68 }}
            >
              <div className="subject-head">
                <SubjectIcon subject={subject} />
                <div className="flex-1">
                  <div className="subject-name">{subject.name}</div>
                  <div className="subject-meta">
                    {plural(questions, 'question')} · {plural(sources, 'source')}
                  </div>
                </div>
                <Toggle
                  checked={subject.active}
                  onChange={() => dispatch({ type: 'subject/toggle', id: subject.id })}
                  label={`${subject.active ? 'Exclude' : 'Include'} ${subject.name} in study`}
                />
              </div>
              {subject.description && <p className="desc clamp-2">{subject.description}</p>}
              <div>
                <div className="progress-row">
                  <span className="name">{subject.active ? 'Mastery' : 'Paused'}</span>
                  <span className="val">{mastery}%</span>
                </div>
                <Progress value={mastery} tone={mastery >= 70 ? 'good' : ''} />
              </div>
              <div className="meta-line">
                <span>{mastered} mastered</span>
                {due > 0 && (
                  <>
                    <span className="dot-sep" />
                    <span>{due} due</span>
                  </>
                )}
                {subject.starter && (
                  <>
                    <span className="dot-sep" />
                    <span>starter</span>
                  </>
                )}
              </div>
              <div className="row between subject-foot">
                <div className="row gap-2">
                  <button type="button" className="icon-btn" onClick={() => openEdit(subject)} aria-label={`Edit ${subject.name}`}>
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => setDeleting(subject)}
                    aria-label={`Delete ${subject.name}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="row gap-6">
                  <Link to={`/upload?subject=${subject.id}`} className="btn btn-ghost btn-sm">
                    <Upload size={13} /> Notes
                  </Link>
                  <Link to={`/practice?subject=${subject.id}`} className="btn btn-soft btn-sm">
                    <Play size={13} /> Practice
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={creating || editing !== null}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        title={editing ? 'Edit subject' : 'New subject'}
        subtitle={editing ? 'Rename, restyle, or re-describe this subject.' : 'Add a subject for another part of your exam.'}
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setCreating(false);
                setEditing(null);
              }}
            >
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={submit}>
              {editing ? 'Save changes' : 'Add subject'}
            </button>
          </>
        }
      >
        {formBody}
      </Modal>

      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete this subject?"
        subtitle="This cannot be undone."
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (deleting) {
                  queueSubjectDelete(deleting.id);
                  dispatch({ type: 'subject/delete', id: deleting.id });
                  toast({ title: 'Subject deleted', message: deleting.name, tone: 'bad' });
                  setDeleting(null);
                }
              }}
            >
              <Trash2 size={15} /> Delete subject
            </button>
          </>
        }
      >
        {deleting && (
          <div className="stack stack-3">
            <p className="small muted">
              Deleting “{deleting.name}” also removes{' '}
              {plural(state.sources.filter((s) => s.subjectId === deleting.id).length, 'source')} and{' '}
              {plural(state.questions.filter((q) => q.subjectId === deleting.id).length, 'question')}, plus their
              progress.
            </p>
            <div className="banner warn">
              <AlertTriangle size={16} /> If you only want to pause it, use the toggle instead.
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
