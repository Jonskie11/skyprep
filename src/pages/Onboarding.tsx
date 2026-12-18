import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Cloud, Plus, Sparkles } from 'lucide-react';
import { useApp } from '../store/store';
import { SUBJECT_CATALOG } from '../store/seed';
import { verseOfDay } from '../lib/verses';
import { queueSubjectDelete } from '../lib/studySync';
import { uid } from '../lib/utils';
import type { Subject } from '../types';
import { SubjectGlyph } from '../components/ui';

const GOALS = [10, 20, 30, 50];

export function Onboarding() {
  const { state, dispatch } = useApp();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(state.profile.name);
  const [examName, setExamName] = useState(state.profile.examName || 'Psychology Board Exam & CHRA');
  const [examDate, setExamDate] = useState(state.profile.examDate ?? '');
  const [dailyGoal, setDailyGoal] = useState(state.profile.dailyGoal || 20);
  const [selected, setSelected] = useState<string[]>(() =>
    state.subjects.filter((subject) => !subject.starter).map((subject) => subject.name)
  );
  const [custom, setCustom] = useState('');
  const [customs, setCustoms] = useState<string[]>([]);
  const { verse } = verseOfDay();

  const groups = useMemo(() => {
    const map = new Map<string, typeof SUBJECT_CATALOG>();
    for (const preset of SUBJECT_CATALOG) {
      const list = map.get(preset.group) ?? [];
      list.push(preset);
      map.set(preset.group, list);
    }
    return [...map.entries()];
  }, []);

  const toggle = (name: string) =>
    setSelected((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));

  const addCustom = () => {
    const clean = custom.trim();
    if (!clean) return;
    if (selected.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setCustom('');
      return;
    }
    setCustoms((prev) => [...prev, clean]);
    setSelected((prev) => [...prev, clean]);
    setCustom('');
  };

  const goHome = () => {
    if (window.location.hash !== '#/') window.location.hash = '#/';
  };

  const finish = () => {
    const existingNames = new Set(state.subjects.map((s) => s.name.toLowerCase()));
    const keepIds = state.subjects.filter((s) => selected.includes(s.name)).map((s) => s.id);
    const newSubjects: Subject[] = [];
    for (const subjectName of selected) {
      if (existingNames.has(subjectName.toLowerCase())) continue;
      const preset = SUBJECT_CATALOG.find((p) => p.name === subjectName);
      newSubjects.push({
        id: uid('sub'),
        name: subjectName,
        icon: preset?.icon ?? 'book',
        color: preset?.color ?? '#38bdf8',
        description: preset?.description ?? 'Your own subject — upload notes to fill it.',
        active: true,
        createdAt: new Date().toISOString(),
      });
    }
    for (const subject of state.subjects) {
      if (subject.starter && !selected.includes(subject.name)) queueSubjectDelete(subject.id);
    }
    dispatch({
      type: 'onboarding/complete',
      subjects: newSubjects,
      keepIds,
      profile: {
        name: name.trim() || 'Friend',
        examName: examName.trim() || 'My board exam',
        examDate: examDate || null,
        dailyGoal,
      },
    });
    goHome();
  };

  const skip = () => {
    dispatch({
      type: 'profile',
      patch: { onboarded: true, name: name.trim() || 'Friend' },
    });
    goHome();
  };

  const canContinue = step === 1 ? selected.length > 0 : true;

  return (
    <div className="onboarding">
      <div className="onboard-card">
        <aside className="onboard-aside">
          <div>
            <div className="row" style={{ gap: 11 }}>
              <span className="brand-mark">
                <Cloud size={21} />
              </span>
              <span>
                <span className="brand-name" style={{ color: '#fff' }}>SkyPrep</span>
                <span className="brand-sub" style={{ color: 'rgba(255,255,255,.75)' }}>Board exam companion</span>
              </span>
            </div>
            <h2>A calm place to prepare for something big.</h2>
            <p>
              Real questions from your own notes, timed mock exams, gentle progress tracking, and a little
              encouragement every single day.
            </p>
          </div>
          <div className="onboard-verse">
            “{verse.text}”
            <span>{verse.ref} · KJV</span>
          </div>
        </aside>

        <div className="onboard-main">
          <div className="onboard-brand">
            <span className="brand-mark" style={{ width: 34, height: 34, borderRadius: 11 }}>
              <Cloud size={17} />
            </span>
            <span className="brand-name">SkyPrep</span>
          </div>
          <div className="step-dots" aria-label={`Step ${step + 1} of 3`}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={`step-dot ${i <= step ? 'active' : ''}`} />
            ))}
          </div>

          {step === 0 && (
            <>
              <div>
                <div className="onboard-title">Welcome. Let’s make this yours.</div>
                <div className="onboard-sub">
                  Tell me a little about you and the exam you’re preparing for. You can change everything later.
                </div>
              </div>
              <div className="stack stack-3">
                <div className="field">
                  <label className="label" htmlFor="ob-name">What should I call you?</label>
                  <input
                    id="ob-name"
                    className="input"
                    placeholder="Your first name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="ob-exam">Exam you’re preparing for</label>
                  <input
                    id="ob-exam"
                    className="input"
                    value={examName}
                    onChange={(e) => setExamName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="ob-date">Exam date <span className="muted" style={{ fontWeight: 500 }}>(optional)</span></label>
                  <input
                    id="ob-date"
                    type="date"
                    className="input"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                  />
                  <span className="help">A countdown helps turn “someday” into a plan.</span>
                </div>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div>
                <div className="onboard-title">What subjects are you reviewing?</div>
                <div className="onboard-sub">
                  Pick only what you need. These become your subjects, and you can switch any of them off later.
                </div>
              </div>
              <div className="stack stack-4">
                {groups.map(([group, presets]) => (
                  <div className="catalog-group" key={group}>
                    <div className="catalog-label">{group}</div>
                    <div className="pick-grid">
                      {presets.map((preset) => {
                        const isSelected = selected.includes(preset.name);
                        return (
                          <button
                            type="button"
                            key={preset.name}
                            className={`pick ${isSelected ? 'selected' : ''}`}
                            onClick={() => toggle(preset.name)}
                            aria-pressed={isSelected}
                          >
                            <span className="ic" style={{ ['--c' as string]: preset.color }}>
                              <SubjectGlyph icon={preset.icon} size={16} />
                            </span>
                            <span className="nm">{preset.name}</span>
                            {isSelected && <Check size={15} className="tick" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {customs.length > 0 && (
                  <div className="catalog-group">
                    <div className="catalog-label">Your own</div>
                    <div className="pick-grid">
                      {customs.map((c) => (
                        <button
                          type="button"
                          key={c}
                          className={`pick ${selected.includes(c) ? 'selected' : ''}`}
                          onClick={() => toggle(c)}
                        >
                          <span className="ic"><SubjectGlyph icon="book" size={16} /></span>
                          <span className="nm">{c}</span>
                          {selected.includes(c) && <Check size={15} className="tick" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="field">
                  <label className="label" htmlFor="ob-custom">Add another subject</label>
                  <div className="row gap-8">
                    <input
                      id="ob-custom"
                      className="input"
                      placeholder="e.g. Criminal Law, Biology…"
                      value={custom}
                      onChange={(e) => setCustom(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustom();
                        }
                      }}
                    />
                    <button type="button" className="btn btn-ghost" onClick={addCustom} disabled={!custom.trim()}>
                      <Plus /> Add
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <div className="onboard-title">One small habit, every day.</div>
                <div className="onboard-sub">
                  A daily question goal keeps momentum gentle and steady. You’ll also get a verse and a note of
                  encouragement each morning.
                </div>
              </div>
              <div className="field">
                <span className="label">Daily question goal</span>
                <div className="row row-wrap gap-8">
                  {GOALS.map((g) => (
                    <button
                      type="button"
                      key={g}
                      className={`chip ${dailyGoal === g ? 'active' : ''}`}
                      onClick={() => setDailyGoal(g)}
                    >
                      {g} questions
                    </button>
                  ))}
                </div>
              </div>
              <div className="banner">
                <Sparkles size={17} style={{ color: 'var(--accent)' }} />
                <div>
                  <strong>You’re set with {selected.length} subject{selected.length === 1 ? '' : 's'}.</strong>{' '}
                  Starter notes and questions are ready in your library. Replace them with your own materials anytime.
                </div>
              </div>
              <div className="verse-card" style={{ boxShadow: 'none' }}>
                <div className="verse-ref">Today’s verse</div>
                <div className="verse-text">“{verse.text}”</div>
                <div className="verse-text" style={{ fontSize: 13, fontStyle: 'normal', fontFamily: 'var(--font)', marginTop: 10 }}>
                  {verse.message}
                </div>
              </div>
            </>
          )}

          <div className="onboard-foot">
            <div className="row gap-8">
              {step > 0 && (
                <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)}>
                  <ArrowLeft /> Back
                </button>
              )}
              <button type="button" className="btn-link" onClick={skip}>
                I’ll explore first
              </button>
            </div>
            {step < 2 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setStep(step + 1)}
                disabled={!canContinue}
              >
                Continue <ArrowRight />
              </button>
            ) : (
              <button type="button" className="btn btn-primary btn-lg" onClick={finish}>
                Enter SkyPrep <ArrowRight />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
