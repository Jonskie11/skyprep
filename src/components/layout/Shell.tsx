import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BookMarked,
  BookOpen,
  Bot,
  Cloud,
  CloudOff,
  Flame,
  GraduationCap,
  Home,
  Layers,
  Library,
  LogOut,
  MessageCircle,
  Moon,
  MoreHorizontal,
  Settings as SettingsIcon,
  Sun,
  Sparkles,
  TrendingUp,
  WifiOff,
  Youtube,
} from 'lucide-react';
import { useApp } from '../../store/store';
import { clearSession } from '../../lib/skychat';
import { daysUntil, formatDate, initials, plural } from '../../lib/utils';
import { overview } from '../../lib/stats';

const MAIN_NAV = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/study', label: 'Study', icon: GraduationCap },
  { to: '/library', label: 'Library', icon: Library },
  { to: '/videos', label: 'Videos', icon: Youtube },
  { to: '/bank', label: 'Question bank', icon: Layers },
];

const INSIGHT_NAV = [
  { to: '/progress', label: 'Progress', icon: TrendingUp },
  { to: '/daily', label: 'Daily light', icon: Sparkles },
  { to: '/assistant', label: 'AI study buddy', icon: Bot },
  { to: '/bible', label: 'Bible', icon: BookOpen },
  { to: '/skychat', label: 'SkyChat', icon: MessageCircle },
];

const MANAGE_NAV = [
  { to: '/subjects', label: 'Subjects', icon: BookMarked },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

const MORE_NAV = [
  { to: '/daily', label: 'Daily light', icon: Sparkles },
  { to: '/assistant', label: 'AI study buddy', icon: Bot },
  { to: '/bible', label: 'Bible', icon: BookOpen },
  { to: '/skychat', label: 'SkyChat', icon: MessageCircle },
  { to: '/videos', label: 'Videos', icon: Youtube },
  { to: '/video', label: 'Video lab', icon: Sparkles },
  { to: '/bank', label: 'Question bank', icon: Layers },
  { to: '/subjects', label: 'Subjects', icon: BookMarked },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

function Brand() {
  return (
    <Link to="/" className="brand" aria-label="SkyPrep home">
      <span className="brand-mark">
        <Cloud size={22} strokeWidth={2.2} />
      </span>
      <span>
        <span className="brand-name">SkyPrep</span>
        <span className="brand-sub">Board exam companion</span>
      </span>
    </Link>
  );
}

function NavItem({ to, label, icon: Icon, badge }: { to: string; label: string; icon: typeof Home; badge?: number }) {
  return (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
      <Icon size={18} strokeWidth={2} />
      <span>{label}</span>
      {badge !== undefined && badge > 0 && <span className="nav-badge">{badge > 99 ? '99+' : badge}</span>}
    </NavLink>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { state, dispatch, syncStatus, pendingSync } = useApp();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const backgroundRef = useRef<HTMLDivElement>(null);
  const stats = overview(state);
  const days = daysUntil(state.profile.examDate);
  const activeSubjects = state.subjects.filter((s) => s.active);
  const dueCount = stats.dueCount;
  const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const isDark = state.settings.theme === 'dark' || state.settings.theme === 'black' || (state.settings.theme === 'system' && systemDark);
  const toggleTheme = () =>
    dispatch({ type: 'settings', patch: { theme: isDark ? 'light' : 'dark' } });
  const signOut = () => {
    clearSession();
    window.location.reload();
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    setMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.documentElement.dataset.accent = state.settings.accent;
  }, [state.settings.accent]);

  useEffect(() => {
    const node = backgroundRef.current;
    if (!node) return;
    if ((state.settings.background ?? 'clouds') === 'minimal') {
      node.style.removeProperty('--pointer-x');
      node.style.removeProperty('--pointer-y');
      node.style.removeProperty('--parallax-x');
      node.style.removeProperty('--parallax-y');
      return;
    }
    let frame = 0;
    let nextX = 50;
    let nextY = 42;
    const paint = () => {
      node.style.setProperty('--pointer-x', `${nextX}%`);
      node.style.setProperty('--pointer-y', `${nextY}%`);
      node.style.setProperty('--parallax-x', `${(nextX - 50) * 0.34}px`);
      node.style.setProperty('--parallax-y', `${(nextY - 42) * 0.34}px`);
      frame = 0;
    };
    const onMove = (event: PointerEvent) => {
      nextX = (event.clientX / Math.max(window.innerWidth, 1)) * 100;
      nextY = (event.clientY / Math.max(window.innerHeight, 1)) * 100;
      if (!frame) frame = window.requestAnimationFrame(paint);
    };
    const onLeave = () => {
      nextX = 50;
      nextY = 42;
      if (!frame) frame = window.requestAnimationFrame(paint);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [state.settings.background]);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <div className="sky-bg" ref={backgroundRef} aria-hidden="true">
        <span className="sky-grain" />
        <Cloud className="cloud c1" size={220} strokeWidth={1} />
        <Cloud className="cloud c2" size={160} strokeWidth={1} />
        <Cloud className="cloud c3" size={180} strokeWidth={1} />
      </div>
      <div className="mobile-top">
        <Link to="/" className="mobile-brand">
          <span className="brand-mark">
            <Cloud size={18} />
          </span>
          SkyPrep
        </Link>
        {!online && (
          <span className="mobile-offline" title="Offline — progress is saved on this device">
            <WifiOff size={14} /> Offline
          </span>
        )}
        <span className="mobile-streak" title="Study streak">
          <Flame size={14} /> {stats.currentStreak === 0 ? 'Start a streak' : `${stats.currentStreak} day${stats.currentStreak === 1 ? '' : 's'}`}
        </span>
      </div>
      <div className="shell">
        <aside className="sidebar" aria-label="Main navigation">
          <Brand />
          <nav className="nav-group">
            <div className="nav-label">Study</div>
            {MAIN_NAV.map((item) => (
              <NavItem key={item.to} {...item} badge={item.to === '/bank' ? dueCount : undefined} />
            ))}
          </nav>
          <nav className="nav-group">
            <div className="nav-label">You</div>
            {INSIGHT_NAV.map((item) => (
              <NavItem key={item.to} {...item} />
            ))}
          </nav>
          <nav className="nav-group">
            <div className="nav-label">Manage</div>
            {MANAGE_NAV.map((item) => (
              <NavItem key={item.to} {...item} />
            ))}
          </nav>
          <div className="sidebar-foot">
            {!online ? (
              <div className="offline-chip" role="status">
                <WifiOff size={13} /> Offline — progress is saved here and will sync when you reconnect
              </div>
            ) : pendingSync > 0 ? (
              <div className={`sync-chip ${syncStatus}`} role="status">
                {syncStatus === 'error' ? <CloudOff size={13} /> : <Cloud size={13} />}
                {syncStatus === 'syncing'
                  ? `Syncing ${plural(pendingSync, 'result')}…`
                  : syncStatus === 'signed-out'
                    ? `Sign in to sync ${plural(pendingSync, 'result')}`
                    : `${plural(pendingSync, 'result')} waiting to sync`}
              </div>
            ) : null}
            <Link to="/settings" className="exam-mini">
              <div className="exam-mini-label">{state.profile.examName || 'Your board exam'}</div>
              {days === null ? (
                <div className="exam-mini-value">Set a date</div>
              ) : days >= 0 ? (
                <div className="exam-mini-value">{days === 0 ? 'Today' : `${days} day${days === 1 ? '' : 's'}`}</div>
              ) : (
                <div className="exam-mini-value">Keep going</div>
              )}
              <div className="exam-mini-sub">
                {days === null
                  ? 'Add your exam date for a countdown'
                  : days >= 0
                    ? `until ${formatDate(state.profile.examDate!, { month: 'long', day: 'numeric' })}`
                    : 'Your exam date has passed — you did it!'}
              </div>
            </Link>
            <button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}>
              {isDark ? <Moon size={15} /> : <Sun size={15} />}
              <span>{isDark ? 'Dark mode' : 'Light mode'}</span>
            </button>
            <Link to="/settings" className="profile-mini">
              <span className="avatar">{initials(state.profile.name)}</span>
              <span className="who">
                <strong>{state.profile.name || 'Friend'}</strong>
                <span>{plural(activeSubjects.length, 'active subject')}</span>
              </span>
            </Link>
            <button type="button" className="theme-toggle" onClick={signOut} title="Sign out or switch account">
              <LogOut size={15} />
              <span>Sign out</span>
            </button>
          </div>
        </aside>
        <main className="main">{children}</main>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {[
          { to: '/', label: 'Home', icon: Home },
          { to: '/study', label: 'Study', icon: GraduationCap },
          { to: '/library', label: 'Library', icon: Library },
          { to: '/progress', label: 'Progress', icon: TrendingUp },
        ].map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
          >
            <Icon />
            <span>{label}</span>
          </NavLink>
        ))}
        <button type="button" className="mobile-nav-item" onClick={() => setMoreOpen(true)}>
          <MoreHorizontal />
          <span>More</span>
        </button>
      </nav>

      {moreOpen && (
        <div className="more-sheet-overlay" onClick={() => setMoreOpen(false)}>
          <div className="more-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="More navigation">
            <div className="handle" />
            <div className="more-grid">
              {MORE_NAV.map(({ to, label, icon: Icon }) => (
                <Link key={to} to={to} className="more-link" onClick={() => setMoreOpen(false)}>
                  <Icon /> {label}
                </Link>
              ))}
              <button type="button" className="more-link" onClick={toggleTheme}>
                {isDark ? <Moon /> : <Sun />} {isDark ? 'Dark mode' : 'Light mode'}
              </button>
              <button type="button" className="more-link" onClick={signOut}>
                <LogOut /> Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
