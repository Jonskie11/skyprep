import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Bell, Maximize2, Mic, MicOff, Phone, PhoneOff, ShieldCheck } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { BiometryType, NativeBiometric } from '@capgo/capacitor-native-biometric';
import { SKYCHAT_ORIGIN, chatUrl, clearSession, loadSession } from '../lib/skychat';
import { useApp } from '../store/store';

const STORAGE_PREFIX = 'skyprep.';

export function SkyChat({ active = true }: { active?: boolean }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const navigate = useNavigate();
  const [call, setCall] = useState<any>(null);
  const [alerts, setAlerts] = useState<NotificationPermission | 'unsupported'>(() => (
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  ));
  const ackedRef = useRef(false);
  const session = loadSession();
  const native = Capacitor.isNativePlatform();
  const messageTarget = native ? '*' : SKYCHAT_ORIGIN;
  const token = session?.offline ? '' : session?.token || '';
  const refreshToken = session?.refreshToken;
  const user = session?.user || null;
  const { state } = useApp();
  const [prefersDark, setPrefersDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return undefined;
    const update = () => setPrefersDark(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const themeSetting = state.settings.theme ?? 'light';
  const theme = themeSetting === 'system'
    ? (prefersDark ? 'dark' : 'light')
    : themeSetting === 'black'
      ? 'dark'
      : themeSetting === 'gray' || themeSetting === 'love'
        ? 'light'
        : themeSetting;
  const skin = themeSetting === 'black' || themeSetting === 'gray' || themeSetting === 'love' ? themeSetting : 'sky';
  const accent = state.settings.accent ?? 'sky';
  const background = state.settings.background ?? 'clouds';
  const [src] = useState(() => chatUrl(theme, accent, background, skin));

  useEffect(() => {
    const onStorageMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow && event.origin !== SKYCHAT_ORIGIN) return;
      const data = event.data;
      if (typeof data?.type !== 'string' || !data.type.startsWith('skychat:storage:')) return;
      const key = String(data.key || '');
      if (!key.startsWith('skychat.')) return;
      let value: string | null = null;
      try {
        if (data.type === 'skychat:storage:get') {
          value = localStorage.getItem(STORAGE_PREFIX + key);
          if (value == null) value = localStorage.getItem(key);
        } else if (data.type === 'skychat:storage:set') {
          localStorage.setItem(STORAGE_PREFIX + key, String(data.value ?? ''));
        } else if (data.type === 'skychat:storage:remove') {
          localStorage.removeItem(STORAGE_PREFIX + key);
          localStorage.removeItem(key);
        }
      } catch {
        value = null;
      }
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'skychat:storage:result', requestId: data.requestId, value },
        messageTarget
      );
    };
    window.addEventListener('message', onStorageMessage);
    return () => window.removeEventListener('message', onStorageMessage);
  }, []);

  useEffect(() => {
    const sendTheme = () => {
      iframeRef.current?.contentWindow?.postMessage({ type: 'skychat:theme', theme, accent, background, skin }, messageTarget);
    };
    const sendToken = () => {
      if (!token) return;
      iframeRef.current?.contentWindow?.postMessage({ type: 'skychat:token', token, refreshToken, user }, messageTarget);
    };
    const sendLock = () => {
      if (active) iframeRef.current?.contentWindow?.postMessage({ type: 'skychat:lock' }, messageTarget);
    };
    const sendActive = () => {
      iframeRef.current?.contentWindow?.postMessage({ type: 'skychat:active', active }, messageTarget);
    };
    const onMessage = async (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow && event.origin !== SKYCHAT_ORIGIN) return;
      const data = event.data;
      if (data?.type === 'skychat:biometric:available') {
        let available = false;
        if (Capacitor.isNativePlatform()) {
          try {
            const result = await NativeBiometric.isAvailable({ useFallback: true });
            available = Boolean(result.isAvailable);
          } catch {
            available = false;
          }
        }
        event.source?.postMessage(
          { type: 'skychat:biometric:result', requestId: data.requestId, available },
          { targetOrigin: event.origin }
        );
        return;
      }
      if (data?.type === 'skychat:biometric:verify') {
        try {
          if (!Capacitor.isNativePlatform()) throw new Error('Native biometric unlock is not available in this browser.');
          await NativeBiometric.verifyIdentity({
            title: 'Unlock SkyChat',
            subtitle: 'Confirm it’s you',
            description: 'Use your fingerprint, face, or phone screen lock.',
            negativeButtonText: 'Cancel',
            useFallback: true,
            maxAttempts: 3,
            allowedBiometryTypes: [
              BiometryType.FINGERPRINT,
              BiometryType.FACE_AUTHENTICATION,
              BiometryType.DEVICE_CREDENTIAL,
            ],
          });
          event.source?.postMessage(
            { type: 'skychat:biometric:result', requestId: data.requestId, ok: true },
            { targetOrigin: event.origin }
          );
        } catch (error) {
          event.source?.postMessage(
            {
              type: 'skychat:biometric:result',
              requestId: data.requestId,
              ok: false,
              error: error instanceof Error ? error.message : 'Fingerprint or phone screen-lock check failed.',
            },
            { targetOrigin: event.origin }
          );
        }
        return;
      }
      if (data?.type === 'skychat:call-state') {
        setCall(data.call || null);
        return;
      }
      if (data?.type === 'skychat:open-call') {
        navigate('/skychat');
        return;
      }
      if (data?.type === 'skychat:signout') {
        clearSession();
        window.location.reload();
        return;
      }
      if (data?.type === 'skychat:auth-ok') {
        ackedRef.current = true;
        return;
      }
      if (data?.type === 'skychat:ready') {
        sendToken();
        sendTheme();
        sendActive();
        sendLock();
      }
    };
    window.addEventListener('message', onMessage);
    sendTheme();
    return () => window.removeEventListener('message', onMessage);
  }, [active, token, theme, accent, background, skin, navigate]);

  useEffect(() => {
    if (!active) return;
    iframeRef.current?.contentWindow?.postMessage({ type: 'skychat:lock' }, messageTarget);
  }, [active]);

  useEffect(() => {
    if (!active) return undefined;
    document.body.classList.add('skychat-active');
    return () => document.body.classList.remove('skychat-active');
  }, [active]);

  // The iframe can finish loading before its message listener is ready, so
  // keep offering the session until the embedded app acknowledges it.
  useEffect(() => {
    ackedRef.current = false;
    if (!token) return undefined;
    const id = window.setInterval(() => {
      if (ackedRef.current) return;
      iframeRef.current?.contentWindow?.postMessage({ type: 'skychat:token', token, refreshToken, user }, messageTarget);
      iframeRef.current?.contentWindow?.postMessage({ type: 'skychat:theme', theme, accent, background, skin }, messageTarget);
    }, 700);
    const stop = window.setTimeout(() => window.clearInterval(id), 12000);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(stop);
    };
  }, [token, theme, accent, background]);

  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage({ type: 'skychat:active', active }, messageTarget);
  }, [active]);

  useEffect(() => {
    if (!call || call.status !== 'incoming' || active) return undefined;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return undefined;
    let alert: Notification | null = null;
    try {
      alert = new Notification(`${call.peer?.name || 'Someone'} is calling`, {
        body: `Incoming ${call.video ? 'video' : 'voice'} call`,
        tag: 'skychat-incoming-call',
        requireInteraction: true,
      });
      alert.onclick = () => {
        window.focus();
        navigate('/skychat');
        alert?.close();
      };
    } catch {
      // Notification construction can fail in a restricted WebView.
    }
    navigator.vibrate?.([220, 90, 220, 90, 420]);
    return () => alert?.close();
  }, [call?.status, call?.peer?.name, call?.video, active, navigate]);

  const postCall = (type: string, extra: Record<string, unknown> = {}) => {
    iframeRef.current?.contentWindow?.postMessage({ type, ...extra }, messageTarget);
  };

  const enableAlerts = async () => {
    if (typeof Notification === 'undefined') return;
    setAlerts(await Notification.requestPermission());
  };

  const answerCall = () => {
    navigate('/skychat');
  };

  const declineCall = () => {
    postCall('skychat:call-decline');
    setCall(null);
  };

  const endCall = () => {
    postCall('skychat:call-end');
    setCall(null);
  };

  const toggleCallMute = () => {
    postCall('skychat:call-mute');
    setCall((current: any) => (current ? { ...current, muted: !current.muted } : current));
  };

  const expandCall = () => {
    navigate('/skychat');
    postCall('skychat:call-expand');
  };

  const callDock = call && !active ? createPortal(
    call.status === 'incoming' ? (
      <div className="sky-call-dock sky-call-dock-incoming" role="dialog" aria-label="Incoming SkyChat call">
        <div className="sky-call-dock-main">
          <span className="sky-call-avatar">
            {call.peer?.avatarUrl
              ? <img src={call.peer.avatarUrl} alt="" />
              : (call.peer?.name || 'S').slice(0, 1).toUpperCase()}
          </span>
          <span className="sky-call-dock-copy">
            <strong>{call.peer?.name || 'Someone'}</strong>
            <small>Incoming {call.video ? 'video' : 'voice'} call</small>
          </span>
        </div>
        <div className="sky-call-dock-actions">
          <button type="button" className="sky-call-answer" onClick={answerCall}>
            <Phone size={15} /> Answer
          </button>
          <button type="button" className="sky-call-hangup" onClick={declineCall} aria-label="Decline call">
            <PhoneOff size={16} />
          </button>
        </div>
      </div>
    ) : (
      <div className="sky-call-dock" role="dialog" aria-label="SkyChat call">
        <button type="button" className="sky-call-dock-main" onClick={expandCall}>
          <span className="sky-call-avatar">
            {call.peer?.avatarUrl
              ? <img src={call.peer.avatarUrl} alt="" />
              : (call.peer?.name || 'S').slice(0, 1).toUpperCase()}
          </span>
          <span className="sky-call-dock-copy">
            <strong>{call.peer?.name || 'Someone'}</strong>
            <small>{call.status === 'active' ? 'On call' : call.status === 'outgoing' ? 'Calling…' : 'Reconnecting…'}</small>
          </span>
          <Maximize2 size={15} />
        </button>
        <div className="sky-call-dock-actions">
          <button type="button" className="sky-call-control" onClick={toggleCallMute} aria-label={call.muted ? 'Unmute' : 'Mute'}>
            {call.muted ? <MicOff size={17} /> : <Mic size={17} />}
          </button>
          <button type="button" className="sky-call-hangup" onClick={endCall} aria-label="End call">
            <PhoneOff size={16} />
          </button>
        </div>
      </div>
    ),
    document.body
  ) : null;

  return (
    <div className={`page skychat-page${active ? '' : ' skychat-preload'}`} aria-hidden={!active}>
      <div className="skychat-head">
        <div>
          <div className="page-title">SkyChat</div>
          <div className="page-sub">A private place to study together.</div>
        </div>
        <div className="skychat-head-actions">
          {alerts !== 'granted' && alerts !== 'unsupported' && (
            <button type="button" className="skychat-alert-btn" onClick={() => void enableAlerts()}>
              <Bell size={14} /> {alerts === 'denied' ? 'Alerts blocked' : 'Call alerts'}
            </button>
          )}
          <span className="skychat-private">
            <ShieldCheck size={14} /> Private
          </span>
        </div>
      </div>
      {callDock}
      <div className="skychat-frame-card">
        <iframe
          ref={iframeRef}
          className="skychat-frame"
          src={src}
          title="SkyChat"
          onLoad={() => {
            if (token) {
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'skychat:token', token, refreshToken, user },
                messageTarget
              );
            }
            iframeRef.current?.contentWindow?.postMessage(
              { type: 'skychat:theme', theme, accent, background, skin },
              messageTarget
            );
            iframeRef.current?.contentWindow?.postMessage({ type: 'skychat:active', active }, messageTarget);
            if (active) {
              iframeRef.current?.contentWindow?.postMessage({ type: 'skychat:lock' }, messageTarget);
            }
          }}
          allow="camera; microphone; display-capture; clipboard-write; fullscreen; identity-credentials-get; publickey-credentials-get; publickey-credentials-create"
        />
      </div>
    </div>
  );
}
