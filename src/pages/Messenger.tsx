import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  ExternalLink,
  Lock,
  MessageSquare,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useApp } from '../store/store';
import { plural, uid } from '../lib/utils';
import {
  PIN_PATTERN,
  hashPin,
  makePinSalt,
  notificationsSupported,
  playBellTone,
  requestPrivateNotificationPermission,
  showPrivateNotification,
  verifyPin,
} from '../lib/private';
import { EmptyState, useToast } from '../components/ui';

const MESSENGER_URL = 'https://www.facebook.com/messages/t';
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'];

function alertTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function messengerWindowFeatures(): string {
  const width = Math.min(520, Math.max(360, Math.round(window.screen.availWidth * 0.42)));
  const height = Math.min(860, Math.max(560, Math.round(window.screen.availHeight * 0.86)));
  const left = Math.max(0, Math.round(window.screen.availWidth / 2 - width / 2));
  const top = Math.max(0, Math.round(window.screen.availHeight / 2 - height / 2));
  return `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`;
}

function openBlankMessengerWindow(): Window | null {
  return window.open('', 'skyprep-messenger-mini', messengerWindowFeatures());
}

function showMessengerInPopup(popup: Window | null): boolean {
  if (!popup) return false;
  try {
    popup.location.href = MESSENGER_URL;
    popup.opener = null;
    popup.focus();
    return true;
  } catch {
    return false;
  }
}

function openMessengerMiniWindow(): boolean {
  return showMessengerInPopup(openBlankMessengerWindow());
}

function PinDots({ length }: { length: number }) {
  return (
    <div className="pin-dots" aria-label={`${length} of 4 digits entered`}>
      {[0, 1, 2, 3].map((index) => (
        <span key={index} className={`pin-dot ${index < length ? 'filled' : ''}`} />
      ))}
    </div>
  );
}

export function PrivateMessenger() {
  const { state, dispatch } = useApp();
  const toast = useToast();
  const messenger = state.settings.messenger;
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState('');
  const [setupPin, setSetupPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pinRef = useRef('');
  const [relayUrl, setRelayUrl] = useState(messenger.relayUrl);
  const [relayToken, setRelayToken] = useState(messenger.relayToken);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    notificationsSupported() ? Notification.permission : 'unsupported'
  );
  const [desktopOpen, setDesktopOpen] = useState(false);
  const desktop = window.skyprepDesktop;

  const unread = useMemo(() => messenger.alerts.filter((alert) => !alert.read).length, [messenger.alerts]);

  useEffect(() => {
    setRelayUrl(messenger.relayUrl);
    setRelayToken(messenger.relayToken);
  }, [messenger.relayUrl, messenger.relayToken]);

  useEffect(() => {
    if (!unlocked) {
      if (desktop?.isDesktop) void desktop.closeMessenger();
      setDesktopOpen(false);
      return;
    }
    const lock = () => {
      if (desktop?.isDesktop) void desktop.closeMessenger();
      setDesktopOpen(false);
      setUnlocked(false);
    };
    document.addEventListener('visibilitychange', lock);
    return () => {
      document.removeEventListener('visibilitychange', lock);
      if (desktop?.isDesktop) void desktop.closeMessenger();
    };
  }, [unlocked, desktop]);

  const launchMessenger = async () => {
    if (desktop?.isDesktop) {
      const opened = await desktop.openMessenger();
      setDesktopOpen(opened);
      if (!opened) {
        toast({
          title: 'Messenger pane did not open',
          message: 'Check your internet connection and try again.',
          tone: 'bad',
        });
      }
      return;
    }
    if (openMessengerMiniWindow()) return;
    toast({
      title: 'Mini browser was blocked',
      message: 'Allow pop-ups for SkyPrep, or use "Open in a tab".',
      tone: 'bad',
    });
  };

  const closeDesktopMessenger = async () => {
    if (!desktop?.isDesktop) return;
    await desktop.closeMessenger();
    setDesktopOpen(false);
  };

  const createPin = async () => {
    setError('');
    if (!PIN_PATTERN.test(setupPin)) {
      setError('Choose exactly four digits.');
      return;
    }
    if (setupPin !== confirmPin) {
      setError('The two PINs do not match.');
      return;
    }
    // Open the popup in the click gesture; navigate only after the PIN is saved.
    const popup = messenger.autoOpen && !desktop?.isDesktop ? openBlankMessengerWindow() : null;
    setSaving(true);
    try {
      const salt = makePinSalt();
      const pinHash = await hashPin(setupPin, salt);
      dispatch({
        type: 'settings',
        patch: { messenger: { ...messenger, pinHash, pinSalt: salt, enabled: true } },
      });
      setSetupPin('');
      setConfirmPin('');
      setUnlocked(true);
      toast({ title: 'Private PIN created', message: 'Your Messenger alerts are now locked behind it.', tone: 'good' });
      if (messenger.autoOpen) {
        if (desktop?.isDesktop) void launchMessenger();
        else if (!showMessengerInPopup(popup)) {
          toast({ title: 'Mini browser was blocked', message: 'Allow pop-ups for SkyPrep, or use “Open in a tab”.', tone: 'bad' });
        }
      }
    } catch (err) {
      popup?.close();
      setError(err instanceof Error ? err.message : 'Could not create the PIN.');
    } finally {
      setSaving(false);
    }
  };

  const unlock = async (candidate: string, popup: Window | null) => {
    if (candidate.length !== 4) return;
    setSaving(true);
    const ok = await verifyPin(candidate, messenger.pinSalt, messenger.pinHash);
    setSaving(false);
    if (ok) {
      setUnlocked(true);
      pinRef.current = '';
      setPin('');
      setError('');
      if (messenger.autoOpen) {
        if (desktop?.isDesktop) void launchMessenger();
        else if (!showMessengerInPopup(popup)) {
          toast({ title: 'Mini browser was blocked', message: 'Allow pop-ups for SkyPrep, or use “Open in a tab”.', tone: 'bad' });
        }
      }
    } else {
      popup?.close();
      pinRef.current = '';
      setPin('');
      setError('That PIN is not correct.');
    }
  };

  const enterDigit = (key: string) => {
    setError('');
    if (key === 'clear') {
      pinRef.current = '';
      setPin('');
      return;
    }
    if (key === 'back') {
      pinRef.current = pinRef.current.slice(0, -1);
      setPin(pinRef.current);
      return;
    }
    const next = `${pinRef.current}${key}`.slice(0, 4);
    pinRef.current = next;
    setPin(next);
    if (next.length === 4) {
      const popup = messenger.autoOpen && !desktop?.isDesktop ? openBlankMessengerWindow() : null;
      window.setTimeout(() => void unlock(next, popup), 0);
    }
  };

  const saveRelay = () => {
    dispatch({
      type: 'settings',
      patch: {
        messenger: {
          ...messenger,
          relayUrl: relayUrl.trim(),
          relayToken: relayToken.trim(),
          enabled: true,
        },
      },
    });
    toast({
      title: 'Messenger relay saved',
      message: relayUrl.trim()
        ? 'SkyPrep will check the relay while the app is open.'
        : 'Alerts are ready; add a relay URL to receive them automatically.',
      tone: 'good',
    });
  };

  const enableNotifications = async () => {
    const result = await requestPrivateNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      toast({ title: 'Notifications enabled', message: 'New alerts will show a generic notification only.', tone: 'good' });
    } else if (result === 'denied') {
      toast({ title: 'Notifications blocked', message: 'You can allow them in your browser settings.', tone: 'bad' });
    }
  };

  const testAlert = () => {
    dispatch({
      type: 'messenger/alerts',
      alerts: [
        {
          id: `test-${uid('alert')}`,
          from: 'Messenger test',
          text: 'This is a sample message. While locked, only the bell and badge appear.',
          receivedAt: new Date().toISOString(),
          read: false,
        },
      ],
    });
    playBellTone();
    showPrivateNotification(1);
    toast({ title: 'Test alert sent', message: 'You should hear the bell and see the private badge.', tone: 'good' });
  };

  if (!messenger.pinHash) {
    return (
      <div className="page">
        <div className="page-head">
          <div className="titles">
            <div className="eyebrow">Private Messenger</div>
            <h1 className="page-title">A quiet bell. A locked door.</h1>
            <p className="page-sub">
              Messenger messages stay hidden. SkyPrep only rings a bell and shows a badge until your four-digit PIN is entered.
            </p>
          </div>
        </div>
        <div className="wa-lock-card card card-pad">
          <div className="wa-lock-icon">
            <ShieldCheck size={28} />
          </div>
          <h2>Create your private PIN</h2>
          <p className="small muted">
            Use four digits you will remember. This PIN locks the private alert window and the Messenger mini browser on this device.
            It cannot be recovered if forgotten.
          </p>
          <label className="field">
            <span className="label">Four-digit PIN</span>
            <input
              className="input pin-input"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={4}
              value={setupPin}
              onChange={(event) => setSetupPin(event.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
            />
          </label>
          <label className="field">
            <span className="label">Confirm PIN</span>
            <input
              className="input pin-input"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={4}
              value={confirmPin}
              onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
            />
          </label>
          {error && <div className="error-text">{error}</div>}
          <button type="button" className="btn btn-primary" onClick={() => void createPin()} disabled={saving}>
            <Lock size={16} /> {saving ? 'Creating…' : 'Create private PIN'}
          </button>
          <p className="tiny muted">Not a replacement for your phone lock. It keeps casual eyes out of SkyPrep.</p>
        </div>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="page">
        <div className="wa-lock-card card card-pad">
          <div className="wa-lock-icon locked">
            <Lock size={28} />
          </div>
          <div className="eyebrow">Private Messenger</div>
          <h1 className="page-title">Enter your PIN</h1>
          <p className="small muted">
            {unread ? `${plural(unread, 'private alert')} waiting.` : 'The private alert window is locked.'}
          </p>
          <PinDots length={pin.length} />
          <div className="pin-pad">
            {KEYS.map((key) => (
              <button
                type="button"
                key={key}
                className={`pin-key ${key === 'clear' ? 'soft' : ''}`}
                onClick={() => enterDigit(key)}
                aria-label={key === 'back' ? 'Backspace' : key === 'clear' ? 'Clear' : key}
              >
                {key === 'back' ? '⌫' : key === 'clear' ? 'Clear' : key}
              </button>
            ))}
          </div>
          {error && <div className="error-text">{error}</div>}
          <p className="tiny muted">
            <BellRing size={13} /> Alerts still ring while locked. Message text stays out of sight.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="titles">
          <div className="eyebrow">Facebook Messenger</div>
          <h1 className="page-title">Your quiet inbox</h1>
          <p className="page-sub">
            A notification bell and badge are all that show while locked. After the PIN, Messenger can open in a compact mini browser.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={() => { void closeDesktopMessenger(); setUnlocked(false); }}>
            <Lock size={15} /> Lock now
          </button>
          <button type="button" className="btn btn-primary" onClick={testAlert}>
            <BellRing size={15} /> Test alert
          </button>
        </div>
      </div>

      <div className="wa-summary-grid">
        <div className="card card-pad wa-stat">
          <Bell size={19} />
          <div>
            <div className="wa-stat-value">{messenger.alerts.length}</div>
            <div className="tiny muted">Private alerts</div>
          </div>
        </div>
        <div className="card card-pad wa-stat">
          <BellRing size={19} />
          <div>
            <div className="wa-stat-value">{unread}</div>
            <div className="tiny muted">Unread since last check</div>
          </div>
        </div>
        <div className="card card-pad wa-stat">
          <ShieldCheck size={19} />
          <div>
            <div className="wa-stat-value">{messenger.pinHash ? 'On' : 'Off'}</div>
            <div className="tiny muted">PIN protection</div>
          </div>
        </div>
      </div>

      <div className="card card-pad stack stack-3">
        <div className="section-head">
          <h2 className="section-title">Messenger mini browser</h2>
          <span className="badge good"><Lock size={11} /> PIN gated</span>
        </div>
        <div className="wa-mini-frame" aria-hidden="true">
          <div className="wa-mini-bar">
            <span className="wa-mini-dots"><i /><i /><i /></span>
            <span className="wa-mini-url">facebook.com/messages/t</span>
            <Lock size={12} />
          </div>
          <div className="wa-mini-body">
            <span className="wa-mini-icon"><MessageSquare size={23} /></span>
            <div>
              <strong>Messenger</strong>
              <p>Opens after your PIN in a compact, dedicated window.</p>
            </div>
          </div>
        </div>
        <p className="small muted">
          {desktop?.isDesktop
            ? 'The Windows app opens Messenger in a native side pane beside SkyPrep — no iframe, no separate popup window.'
            : 'Facebook blocks other sites from embedding Messenger, so SkyPrep opens the official Messenger page in a small popup window that works like a mini browser.'}{' '}
          It opens directly at <code>facebook.com/messages/t</code>.
        </p>
        <div className="row row-wrap gap-8">
          <button type="button" className="btn btn-primary" onClick={() => void launchMessenger()}>
            <MessageSquare size={16} /> {desktop?.isDesktop ? 'Open Messenger pane' : 'Open Messenger mini browser'}
          </button>
          {desktopOpen && (
            <button type="button" className="btn btn-ghost" onClick={() => void closeDesktopMessenger()}>
              Close Messenger pane
            </button>
          )}
          <a className="btn btn-ghost" href={MESSENGER_URL} target="_blank" rel="noreferrer">
            Open in a tab <ExternalLink size={13} />
          </a>
          <a className="btn btn-ghost" href="fb-messenger://" target="_blank" rel="noreferrer">
            Open Messenger app <ExternalLink size={13} />
          </a>
        </div>
        <button
          type="button"
          className="wa-toggle-row"
          aria-pressed={messenger.autoOpen}
          onClick={() =>
            dispatch({ type: 'settings', patch: { messenger: { ...messenger, autoOpen: !messenger.autoOpen } } })
          }
        >
          <span className={`switch ${messenger.autoOpen ? 'on' : ''}`} aria-hidden="true" />
          <span>
            <strong>Open Messenger after PIN</strong>
            <small>Launch the Messenger mini browser automatically when the correct PIN is entered.</small>
          </span>
        </button>
      </div>

      <div className="card card-pad stack stack-3">
        <div className="section-head"><h2 className="section-title">Connect Facebook Messenger</h2></div>
        <p className="small muted" style={{ marginTop: -8 }}>
          Open Messenger here, or connect a forwarding relay for automatic alerts.
        </p>
        <div className="row row-wrap gap-8">
          <button type="button" className="btn btn-primary" onClick={() => void launchMessenger()}>
            <MessageSquare size={16} /> Open Messenger
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void enableNotifications()}>
            <Bell size={16} />
            {permission === 'granted' ? 'Notifications on' : permission === 'denied' ? 'Notifications blocked' : 'Enable notifications'}
          </button>
        </div>
        <div className="banner">
          <Info size={16} />
          <span>
            Facebook does not let websites read personal Messenger chats directly. Automatic alerts need a small relay or automation
            (Make, Zapier, or the Meta Messenger Platform) that sends each alert to a webhook. SkyPrep only shows a bell and badge until you unlock.
          </span>
        </div>
        <div className="input-row">
          <label className="field flex-1">
            <span className="label">Alert relay webhook URL</span>
            <input
              className="input"
              value={relayUrl}
              onChange={(event) => setRelayUrl(event.target.value)}
              placeholder="https://your-relay.example.com/skyprep"
            />
          </label>
          <label className="field flex-1">
            <span className="label">Relay token (optional)</span>
            <input
              className="input"
              value={relayToken}
              onChange={(event) => setRelayToken(event.target.value)}
              placeholder="Bearer token"
              type="password"
            />
          </label>
        </div>
        <div className="row row-wrap gap-8">
          <button type="button" className="btn btn-primary" onClick={saveRelay}>
            <Bell size={15} /> Save relay
          </button>
          <span className="tiny muted">
            Expected JSON: <code>{'{"messages":[{"id":"1","from":"Name","text":"Message"}]}'}</code>
          </span>
        </div>
        <p className="tiny muted">
          The relay is checked while SkyPrep is open. Turn on notifications for a generic system notification when a new alert arrives.
        </p>
      </div>

      <div className="card card-pad stack stack-3">
        <div className="section-head">
          <h2 className="section-title">Private inbox</h2>
          {messenger.alerts.length ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => dispatch({ type: 'messenger/read' })}>
              <CheckCheck size={14} /> Mark all read
            </button>
          ) : null}
        </div>
        <p className="small muted" style={{ marginTop: -8 }}>
          Only visible while this page is unlocked.
        </p>
        {messenger.alerts.length === 0 ? (
          <EmptyState
            title="No private alerts yet"
            text="Use Test alert to see how the bell and badge behave. Once a relay is connected, new Messenger alerts appear here after you unlock."
            action={<button type="button" className="btn btn-primary" onClick={testAlert}><BellRing size={15} /> Send test alert</button>}
          />
        ) : (
          <div className="stack stack-2">
            {messenger.alerts.map((alert) => (
              <div key={alert.id} className={`wa-alert ${alert.read ? '' : 'unread'}`}>
                <div className="wa-alert-top">
                  <div className="row gap-6" style={{ minWidth: 0 }}>
                    <span className="wa-alert-dot" />
                    <strong>{alert.from}</strong>
                    <span className="tiny muted">{alertTime(alert.receivedAt)}</span>
                  </div>
                  <div className="row gap-2">
                    {!alert.read && (
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => dispatch({ type: 'messenger/read', id: alert.id })}
                        aria-label="Mark alert read"
                      >
                        <CheckCheck size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={() => dispatch({ type: 'messenger/delete', id: alert.id })}
                      aria-label="Delete alert"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
                <p>{alert.text}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Info({ size = 16 }: { size?: number }) {
  return <span className="wa-info" aria-hidden="true" style={{ width: size, height: size }}>i</span>;
}
