import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, FileText, Quote } from 'lucide-react';
import { useApp } from '../store/store';
import { formatDate } from '../lib/utils';
import { Modal } from './ui';

function highlight(text: string, excerpt?: string): ReactNode {
  if (!excerpt) return text;
  const needle = excerpt.slice(0, 70).trim();
  if (needle.length < 10) return text;
  const index = text.toLowerCase().indexOf(needle.toLowerCase());
  if (index < 0) return text;
  return (
    <>
      {text.slice(0, index)}
      <mark className="highlight">{text.slice(index, index + needle.length)}</mark>
      {text.slice(index + needle.length)}
    </>
  );
}

export function SourceViewer({
  sourceId,
  questionId,
  onClose,
}: {
  sourceId?: string;
  questionId?: string;
  onClose: () => void;
}) {
  const { state } = useApp();
  const [showFull, setShowFull] = useState(false);
  const source = state.sources.find((s) => s.id === sourceId);
  const question = questionId ? state.questions.find((q) => q.id === questionId) : undefined;
  const subject = source ? state.subjects.find((s) => s.id === source.subjectId) : undefined;

  const paragraphs = useMemo(() => {
    if (!source) return [];
    const raw = source.pages?.length ? source.pages.join('\n\n') : source.text;
    return raw
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }, [source]);

  const shown = showFull ? paragraphs : paragraphs.slice(0, 14);

  return (
    <Modal
      open
      onClose={onClose}
      title={source ? source.title : 'Source not found'}
      subtitle={source ? `${subject?.name ?? 'Library'}${source.author ? ` · ${source.author}` : ''}${question?.page ? ` · page ${question.page}` : ''}` : undefined}
      wide
      footer={
        <>
          {source && (
            <Link className="btn btn-ghost" to={`/library/${source.id}`} onClick={onClose}>
              <BookOpen /> Open in library
            </Link>
          )}
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      {!source ? (
        <p className="muted">This question’s source was removed.</p>
      ) : (
        <div className="stack stack-4">
          <div className="row row-wrap tiny muted">
            <span className="row gap-6">
              <FileText size={13} /> {source.wordCount.toLocaleString()} words
            </span>
            <span className="dot-sep" />
            <span>Added {formatDate(source.createdAt)}</span>
            {source.fileName && (
              <>
                <span className="dot-sep" />
                <span className="truncate" style={{ maxWidth: 240 }}>
                  {source.fileName}
                </span>
              </>
            )}
          </div>
          {question?.excerpt && (
            <div className="explain" style={{ marginTop: 0 }}>
              <div className="explain-title">
                <Quote size={14} /> Where this question comes from
              </div>
              <div className="source-quote" style={{ borderLeft: 0, paddingLeft: 0, marginTop: 6 }}>
                “{question.excerpt}”
              </div>
            </div>
          )}
          <div>
            <div className="section-title" style={{ marginBottom: 8 }}>
              Source text
            </div>
            <div
              style={{
                maxHeight: '42vh',
                overflowY: 'auto',
                padding: '16px 18px',
                borderRadius: 14,
                background: 'var(--sky-50)',
                border: '1px solid var(--line)',
                fontSize: 13.5,
                lineHeight: 1.8,
                color: 'var(--ink-soft)',
              }}
            >
              {shown.map((p, i) => (
                <p key={i} style={{ margin: '0 0 12px' }}>
                  {highlight(p, question?.excerpt)}
                </p>
              ))}
              {!showFull && paragraphs.length > 14 && (
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setShowFull(true)}>
                  Show the rest of this source
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
