import { CheckCircle2, ChevronRight, Sparkles } from 'lucide-react';
import { useApp } from '../store/store';
import { devotionFor, type Verse } from '../lib/verses';
import { formatDate, todayKey } from '../lib/utils';
import { SectionHead } from './ui';

export function DevotionCard({ verse, index }: { verse: Verse; index: number }) {
  const { state, dispatch } = useApp();
  const dateKey = todayKey();
  const prepared = state.aiDevotions[dateKey];
  const generated = prepared && prepared.verseRef === verse.ref && prepared.gospel && prepared.walk ? prepared : null;
  const devotion = generated ?? devotionFor(verse, index);
  const gospel =
    devotion.gospel ??
    'The gospel is the ground of this verse: Jesus lived, died, and rose so you can be forgiven, adopted, and brought near to God. Let this truth lead you to worship, not just to try harder.';
  const walk = devotion.walk ?? devotion.apply;
  const doneToday = state.devotionLog[dateKey] === verse.ref;
  const responseKey = `${dateKey}::${verse.ref}`;
  const response = state.devotionResponses[responseKey];
  const savedResponses = Object.values(state.devotionResponses)
    .filter((item) => item.text.trim())
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <>
      <div className="card card-pad devotion-card">
        <SectionHead
          title="Time with God"
          action={
            generated ? (
              <span className="badge good"><Sparkles size={12} /> AI prepared</span>
            ) : doneToday ? (
              <span className="badge good"><CheckCircle2 size={12} /> Done today</span>
            ) : (
              <Sparkles size={16} style={{ color: 'var(--accent)' }} />
            )
          }
        />
        <div className="devotion-title">{devotion.title}</div>
        <div className="devotion-verse">
          <span className="devotion-verse-ref">{verse.ref}</span>
          <p>“{generated?.verseText || verse.text}”</p>
        </div>
        <div className="devotion-steps">
          <div className="devotion-step">
            <span className="devotion-label">1 · Who God is</span>
            <p>{devotion.lesson}</p>
          </div>
          <div className="devotion-step">
            <span className="devotion-label">2 · What this means</span>
            <p>{devotion.learn}</p>
          </div>
          <div className="devotion-step">
            <span className="devotion-label">3 · Grace in Christ</span>
            <p>{gospel}</p>
          </div>
          <div className="devotion-step">
            <span className="devotion-label">4 · Reflect</span>
            <p>{devotion.reflect}</p>
          </div>
          <div className="devotion-step">
            <span className="devotion-label">5 · Pray</span>
            <p>{devotion.pray}</p>
          </div>
          <div className="devotion-step">
            <span className="devotion-label">6 · Walk with God today</span>
            <p>{walk}</p>
          </div>
          <div className="devotion-step">
            <span className="devotion-label">7 · Study as worship</span>
            <p>{devotion.study}</p>
          </div>
        </div>
        <div className="field mt-3">
          <label className="label" htmlFor="devotion-response">Your response</label>
          <textarea
            id="devotion-response"
            className="textarea"
            style={{ minHeight: 120 }}
            placeholder="What is God teaching you about Himself? What is one way you will draw near to Him today?"
            value={response?.text ?? ''}
            onChange={(event) =>
              dispatch({
                type: 'devotion/response',
                date: dateKey,
                ref: verse.ref,
                text: event.target.value,
                updatedAt: new Date().toISOString(),
              })
            }
          />
          <div className="row between mt-2">
            <span className="tiny muted">Saved privately on this device. You can retrieve it below.</span>
            <span className={`badge ${response?.text.trim() ? 'good' : ''}`}>
              {response?.text.trim() ? 'Saved' : 'Not written yet'}
            </span>
          </div>
        </div>
        <div className="row between row-wrap gap-8">
          <span className="tiny muted">
            {doneToday ? 'Your time with God is marked for today. Keep walking with Him.' : 'A few quiet minutes with God before the books open again.'}
          </span>
          <button
            type="button"
            className={`btn ${doneToday ? 'btn-ghost' : 'btn-primary'} btn-sm`}
            disabled={doneToday}
            onClick={() => dispatch({ type: 'devotion/complete', date: dateKey, ref: verse.ref })}
          >
            {doneToday ? <CheckCircle2 size={14} /> : <Sparkles size={14} />}
            {doneToday ? 'Devotion complete' : 'Mark devotion done'}
          </button>
        </div>
      </div>

      <div className="card card-pad">
        <SectionHead
          title="Saved devotional responses"
          action={<span className="badge">{savedResponses.length}</span>}
        />
        {savedResponses.length === 0 ? (
          <p className="small muted mt-2">
            Write your response above and it will appear here so you can return to it later.
          </p>
        ) : (
          <div className="saved-responses">
            {savedResponses.map((item) => (
              <details className="saved-response" key={`${item.date}::${item.ref}`}>
                <summary>
                  <span className="saved-response-ref">{item.ref}</span>
                  <span className="saved-response-date">{formatDate(item.date)}</span>
                  <ChevronRight size={14} />
                </summary>
                <p>{item.text}</p>
              </details>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
