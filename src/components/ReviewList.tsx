import { useState } from 'react';
import { Check, BookOpen, X } from 'lucide-react';
import { useApp } from '../store/store';
import type { AttemptItem } from '../types';
import { SourceViewer } from './SourceViewer';
import { TypeBadge } from './ui';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function ReviewList({ items }: { items: AttemptItem[] }) {
  const { state } = useApp();
  const [sourceFor, setSourceFor] = useState<{ sourceId?: string; questionId: string } | null>(null);

  return (
    <div>
      {items.map((item, index) => {
        const q = state.questions.find((question) => question.id === item.questionId);
        if (!q) return null;
        const chosen = item.choice;
        return (
          <details key={`${item.questionId}-${index}`} className="review-item" open={!item.correct && index < 3}>
            <summary className="review-head" style={{ cursor: 'pointer', listStyle: 'none' }}>
              <span className={`review-num ${item.correct ? 'correct' : 'wrong'}`}>{index + 1}</span>
              <span className="review-stem">
                {q.stem}
                <span className="row gap-6 mt-2">
                  <TypeBadge type={q.type} />
                  {item.flagged && <span className="badge warn">Flagged</span>}
                </span>
              </span>
              <span className={`badge ${item.correct ? 'good' : 'bad'}`} style={{ flex: 'none' }}>
                {item.correct ? 'Correct' : 'Missed'}
              </span>
            </summary>
            <div className="review-body">
              {q.choices.map((choice, j) => {
                const isAnswer = j === q.answer;
                const isChosen = j === chosen;
                return (
                  <div
                    key={j}
                    className={`review-choice ${isAnswer ? 'correct' : isChosen ? 'wrong' : ''}`.trim()}
                  >
                    <span className="letter">{LETTERS[j]}.</span>
                    <span style={{ flex: 1 }}>{choice}</span>
                    {isAnswer && <Check size={13} />}
                    {isChosen && !isAnswer && <X size={13} />}
                  </div>
                );
              })}
              <div className="review-explain">
                <strong>Why: </strong>
                {q.explanation}
              </div>
              {q.sourceId && (
                <button
                  type="button"
                  className="source-link"
                  onClick={() => setSourceFor({ sourceId: q.sourceId, questionId: q.id })}
                >
                  <BookOpen size={13} /> View source{q.page ? ` · page ${q.page}` : ''}
                </button>
              )}
            </div>
          </details>
        );
      })}
      {sourceFor && (
        <SourceViewer sourceId={sourceFor.sourceId} questionId={sourceFor.questionId} onClose={() => setSourceFor(null)} />
      )}
    </div>
  );
}
