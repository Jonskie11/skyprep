import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Atom,
  Banknote,
  BarChart3,
  BookOpen,
  Brain,
  Briefcase,
  Calculator,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  Cloud,
  Compass,
  FlaskConical,
  Gavel,
  Globe2,
  GraduationCap,
  HeartPulse,
  Info,
  Landmark,
  Languages,
  Microscope,
  PenLine,
  Puzzle,
  Scale,
  Search,
  Shield,
  Sigma,
  Sprout,
  Stethoscope,
  Target,
  TrendingUp,
  Users,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import type { Difficulty, QuestionType, Subject } from '../types';
import { clamp } from '../lib/utils';

const SUBJECT_GLYPHS: Record<string, LucideIcon> = {
  brain: Brain,
  chart: BarChart3,
  puzzle: Puzzle,
  heart: HeartPulse,
  sprout: Sprout,
  briefcase: Briefcase,
  users: Users,
  scale: Scale,
  compass: Compass,
  search: Search,
  graduation: GraduationCap,
  banknote: Banknote,
  trend: TrendingUp,
  calculator: Calculator,
  book: BookOpen,
  flask: FlaskConical,
  globe: Globe2,
  pen: PenLine,
  microscope: Microscope,
  landmark: Landmark,
  target: Target,
  shield: Shield,
  clock: Clock,
  gavel: Gavel,
  stethoscope: Stethoscope,
  languages: Languages,
  sigma: Sigma,
  atom: Atom,
  coins: CircleDollarSign,
};

export function SubjectGlyph({
  icon,
  size = 18,
  color,
  strokeWidth = 2,
}: {
  icon?: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const Icon = SUBJECT_GLYPHS[icon ?? 'book'] ?? BookOpen;
  return <Icon size={size} color={color} strokeWidth={strokeWidth} aria-hidden="true" />;
}

export function Ring({
  value,
  size = 78,
  stroke = 7,
  label,
  sub,
}: {
  value: number;
  size?: number;
  stroke?: number;
  label?: string;
  sub?: string;
}) {
  const id = `ring-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamp(value, 0, 100) / 100) * circumference;
  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#0369a1" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className="ring-track"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="ring-fill"
          style={{ stroke: `url(#${id})` }}
        />
      </svg>
      <div className="ring-center">
        <strong>{label ?? `${Math.round(value)}%`}</strong>
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}

export function Progress({
  value,
  tone = '',
  size = '',
}: {
  value: number;
  tone?: '' | 'good' | 'warn' | 'violet';
  size?: '' | 'sm' | 'lg';
}) {
  return (
    <div className={`progress ${tone} ${size}`.trim()} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${clamp(value, 0, 100)}%` }} />
    </div>
  );
}

export function SubjectIcon({ subject, size = 44 }: { subject?: Subject; size?: number }) {
  return (
    <div
      className="subject-icon"
      style={{ width: size, height: size, ['--c' as string]: subject?.color ?? '#38bdf8' }}
      aria-hidden="true"
    >
      <SubjectGlyph
        icon={subject?.icon}
        size={size * 0.47}
        color={`color-mix(in srgb, ${subject?.color ?? '#38bdf8'} 70%, #0b2540)`}
      />
    </div>
  );
}

const TYPE_LABELS: Record<QuestionType, string> = {
  definition: 'Definition',
  cloze: 'Fill in the blank',
  author: 'Author / theorist',
  acronym: 'Acronym',
  date: 'Dates',
  manual: 'Custom',
  imported: 'Imported',
  truefalse: 'True / False',
  application: 'Application',
  seed: 'Starter',
};

export function TypeBadge({ type }: { type: QuestionType }) {
  return <span className="badge neutral">{TYPE_LABELS[type] ?? type}</span>;
}

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  const tone = difficulty === 'easy' ? 'good' : difficulty === 'hard' ? 'bad' : 'warn';
  return <span className={`badge ${tone}`}>{difficulty[0].toUpperCase() + difficulty.slice(1)}</span>;
}

export function SectionHead({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-head">
      <h2 className="section-title">{title}</h2>
      {action}
    </div>
  );
}

export function Stat({
  label,
  value,
  foot,
  icon,
  tone,
}: {
  label: string;
  value: ReactNode;
  foot?: ReactNode;
  icon?: ReactNode;
  tone?: 'good' | 'warn' | 'violet';
}) {
  return (
    <div className="stat-card">
      {icon && <div className={`stat-icon ${tone ?? ''}`}>{icon}</div>}
      <div className="stat">
        <span className="stat-label">{label}</span>
        <span className="stat-value">{value}</span>
        {foot && <span className="stat-foot">{foot}</span>}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  text,
  action,
  icon,
}: {
  title: string;
  text: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-art">{icon ?? <Cloud size={54} strokeWidth={1.2} />}</div>
      <div className="empty-title">{title}</div>
      <p className="empty-text">{text}</p>
      {action && <div className="empty-actions">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`modal ${wide ? 'wide' : ''}`.trim()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            <div className="modal-title">{title}</div>
            {subtitle && <div className="modal-sub">{subtitle}</div>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <X />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

type ToastTone = '' | 'good' | 'bad';
interface ToastItem {
  id: number;
  title: string;
  message?: string;
  tone: ToastTone;
}

const ToastContext = createContext<(t: { title: string; message?: string; tone?: ToastTone }) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((t: { title: string; message?: string; tone?: ToastTone }) => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev.slice(-2), { id, title: t.title, message: t.message, tone: t.tone ?? '' }]);
    setTimeout(() => setItems((prev) => prev.filter((i) => i.id !== id)), 4200);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.tone}`}>
            {t.tone === 'good' ? <CheckCircle2 size={18} color="#0f9d76" /> : t.tone === 'bad' ? <XCircle size={18} color="#dc2648" /> : <Info size={18} color="#0284c7" />}
            <div>
              <strong>{t.title}</strong>
              {t.message && <span>{t.message}</span>}
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

export function Confetti({ show }: { show: boolean }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 46 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.9,
        duration: 2.4 + Math.random() * 1.8,
        color: ['#38bdf8', '#0ea5e9', '#7dd3fc', '#fbbf24', '#34d399', '#f472b6'][i % 6],
        rotate: Math.random() * 360,
      })),
    []
  );
  if (!show) return null;
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          style={{
            left: `${p.left}%`,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            transform: `rotate(${p.rotate}deg)`,
          }}
        />
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      className={`switch ${checked ? 'on' : ''}`.trim()}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
    />
  );
}
