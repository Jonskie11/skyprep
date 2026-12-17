import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { CheckCircle2, CloudUpload, FolderOpen, LoaderCircle, ShieldCheck } from 'lucide-react';
import { Modal, useToast } from './ui';
import { getDriveConnectUrl, getDriveStatus } from '../lib/studySync';

const SNOOZE_KEY = 'skyprep.drive.snoozeUntil';
const SNOOZE_DAYS = 7;

function snoozed() {
  return Number(localStorage.getItem(SNOOZE_KEY) || 0) > Date.now();
}

export function DriveOnboarding() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();
  const openRef = useRef(false);
  const checkedRef = useRef(false);
  const pollRef = useRef<number | undefined>(undefined);
  const popupRef = useRef<Window | null>(null);
  const doneRef = useRef(false);

  const hide = useCallback(() => {
    openRef.current = false;
    setOpen(false);
  }, []);

  const finish = useCallback((announce = false) => {
    if (doneRef.current) return;
    doneRef.current = true;
    if (pollRef.current) window.clearInterval(pollRef.current);
    localStorage.removeItem(SNOOZE_KEY);
    hide();
    setBusy(false);
    if (announce) {
      toast({ title: 'Google Drive connected', message: 'New reviewer files will back up automatically.', tone: 'good' });
    }
  }, [hide, toast]);

  const check = useCallback(async (prompt: boolean) => {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#/drive-connect')) return false;
    try {
      const status = await getDriveStatus();
      if (status.connected) {
        finish(openRef.current);
        return true;
      }
      if (status.error) return false;
      if (Capacitor.isNativePlatform()) setBusy(false);
      if (prompt && !snoozed()) {
        openRef.current = true;
        setOpen(true);
      }
    } catch {
      // Drive is optional; a failed status check should not interrupt studying.
    }
    return false;
  }, [finish]);

  useEffect(() => {
    if (checkedRef.current) return;
    checkedRef.current = true;
    const timer = window.setTimeout(() => void check(true), 1200);
    return () => window.clearTimeout(timer);
  }, [check]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'skyprep:drive' && event.data.connected) void check(false);
    };
    const onDeepLink = () => void check(false);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check(false);
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('skyprep:drive-connected', onDeepLink);
    document.addEventListener('visibilitychange', onVisible);
    let appState: { remove: () => void } | undefined;
    if (Capacitor.isNativePlatform()) {
      void NativeApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) void check(false);
      }).then((handle) => {
        appState = handle;
      });
    }
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('skyprep:drive-connected', onDeepLink);
      document.removeEventListener('visibilitychange', onVisible);
      appState?.remove();
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [check]);

  const connect = async () => {
    setBusy(true);
    setError('');
    try {
      const native = Capacitor.isNativePlatform();
      const { url } = await getDriveConnectUrl(native);
      if (native) {
        await Browser.open({ url });
      } else {
        popupRef.current = window.open(url, 'skyprep-drive', 'popup=yes,width=520,height=720');
        if (!popupRef.current) {
          setError('Allow popups for SkyPrep, then try again.');
          setBusy(false);
          return;
        }
      }
      if (pollRef.current) window.clearInterval(pollRef.current);
      pollRef.current = window.setInterval(() => {
        if (!native && popupRef.current?.closed) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          pollRef.current = undefined;
          setBusy(false);
          return;
        }
        void check(false);
      }, 2000);
      window.setTimeout(() => {
        if (pollRef.current) window.clearInterval(pollRef.current);
        setBusy(false);
      }, 10 * 60 * 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start Google Drive connection.');
      setBusy(false);
    }
  };

  const dismiss = () => {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 24 * 60 * 60 * 1000));
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = undefined;
    popupRef.current?.close();
    popupRef.current = null;
    setBusy(false);
    hide();
  };

  return (
    <Modal
      open={open}
      onClose={dismiss}
      title="Back up your reviewers?"
      subtitle="Connect your Google Drive"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={dismiss}>
            Not now
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void connect()} disabled={busy}>
            {busy ? <LoaderCircle size={16} className="spin" /> : <CloudUpload size={16} />} Connect Google Drive
          </button>
        </>
      }
    >
      <div className="drive-onboard">
        <div className="drive-onboard-art">
          <CloudUpload size={30} />
        </div>
        <p className="drive-onboard-lead">
          Keep every reviewer safe. SkyPrep will copy new files to a <strong>SkyPrep</strong> folder in your own Google Drive.
        </p>
        <ul className="drive-onboard-list">
          <li>
            <FolderOpen size={16} />
            <span>Your own private folder, separate from everyone else.</span>
          </li>
          <li>
            <ShieldCheck size={16} />
            <span>SkyPrep only sees the files it creates. It cannot read the rest of your Drive.</span>
          </li>
          <li>
            <CheckCircle2 size={16} />
            <span>One connection, then every new upload backs up automatically.</span>
          </li>
        </ul>
        <p className="tiny muted" style={{ margin: 0 }}>
          You can disconnect anytime in Settings.
        </p>
        {error && <div className="auth-error">{error}</div>}
      </div>
    </Modal>
  );
}
