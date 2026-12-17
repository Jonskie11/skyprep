import { useNavigate } from 'react-router-dom';
import { ArrowRight, Layers, Play, Timer, TrendingUp, Upload } from 'lucide-react';
import { useApp } from '../store/store';
import { Modal } from './ui';

const STEPS = [
  {
    icon: Play,
    title: 'Practice with instant feedback',
    body: 'Answer one item at a time. You will see the correct answer, a clear explanation, and the exact source passage right away.',
    bg: '#e0f2fe',
    fg: '#0369a1',
  },
  {
    icon: Timer,
    title: 'Take a timed exam',
    body: 'Pick your subjects and a time limit. The timer runs, answers lock on submit, and you get a full score report by subject.',
    bg: '#ede9fe',
    fg: '#6d28d9',
  },
  {
    icon: Upload,
    title: 'Upload your own reviewer',
    body: 'Add a PDF, Word, PowerPoint, Excel, OpenDocument, RTF, HTML, or text reviewer — or paste notes. SkyPrep extracts the text and turns it into multiple-choice questions linked to the source.',
    bg: '#dcfce7',
    fg: '#15803d',
  },
  {
    icon: Layers,
    title: 'Build your question bank',
    body: 'Search, filter, bookmark, and edit every generated question. Turn subjects on or off any time you want to focus.',
    bg: '#fef3c7',
    fg: '#b45309',
  },
  {
    icon: TrendingUp,
    title: 'Track progress and keep going',
    body: 'See mastery, weak spots, streaks, and study time. Every day you will get a verse and a short message to keep you going.',
    bg: '#fce7f3',
    fg: '#be185d',
  },
];

export function QuickGuide() {
  const { state, dispatch } = useApp();
  const navigate = useNavigate();
  const open = !state.profile.guideSeen;

  const close = (to?: string) => {
    dispatch({ type: 'profile', patch: { guideSeen: true } });
    if (to) navigate(to);
  };

  return (
    <Modal
      open={open}
      onClose={() => close()}
      title="A quick tour of SkyPrep"
      subtitle="Five things to know before your first study session."
      wide
      footer={
        <>
          <span className="tiny muted">You can reopen this guide from Settings.</span>
          <button type="button" className="btn btn-ghost" onClick={() => close('/')}>
            Explore home
          </button>
          <button type="button" className="btn btn-primary" onClick={() => close('/study')}>
            Start studying <ArrowRight size={15} />
          </button>
        </>
      }
    >
      <div className="guide-list">
        {STEPS.map(({ icon: Icon, title, body, bg, fg }) => (
          <div className="guide-item" key={title}>
            <span className="guide-icon" style={{ background: bg, color: fg }}>
              <Icon size={18} />
            </span>
            <div>
              <strong>{title}</strong>
              <p>{body}</p>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
