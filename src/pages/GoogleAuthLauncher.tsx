import { useEffect, useRef, useState } from 'react';
import { Cloud, LoaderCircle } from 'lucide-react';
import { getSupabase } from '../lib/supabase';
import { saveSession, skySessionFromAccessToken, startGoogleOAuth, type SkySession } from '../lib/skychat';
import { clearGoogleReturn, googleNativeRequested, rememberGoogleNative, rememberGoogleReturn, storedGoogleReturn } from '../lib/googleAuthReturn';

function safeReturn(value: string | null): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
    if (local && url.pathname.startsWith('/auth/')) return url;
    if (url.origin === window.location.origin) return url;
  } catch {
    // Ignore malformed return URLs.
  }
  return null;
}

export function GoogleAuthLauncher() {
  const [status, setStatus] = useState('Opening Google…');
  const [failed, setFailed] = useState(false);
  const [manualLink, setManualLink] = useState('');
  const startedRef = useRef(false);
  const doneRef = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const native = params.get('native') === '1' || googleNativeRequested();
    const returnTo = safeReturn(params.get('return') || storedGoogleReturn() || null);
    if (params.get('return')) rememberGoogleReturn(String(params.get('return')));
    if (params.get('native') === '1') rememberGoogleNative();
    const oauthError = params.get('error_description')
      || params.get('error')
      || hash.get('error_description')
      || hash.get('error');
    if (oauthError) {
      setStatus(oauthError.replace(/\+/g, ' '));
      setFailed(true);
      return undefined;
    }

    const supabase = getSupabase();
    if (!supabase) {
      setStatus('Supabase is not configured for this build.');
      setFailed(true);
      return undefined;
    }

    let cancelled = false;
    let timer: number | undefined;
    const finish = async (session: { access_token?: string; refresh_token?: string } | null | undefined) => {
      if (!session?.access_token || doneRef.current || cancelled) return;
      doneRef.current = true;
      setStatus('Finishing sign-in…');
      try {
        const next: SkySession = await skySessionFromAccessToken(session.access_token, session.refresh_token);
        if (cancelled) return;
        if (native) {
          clearGoogleReturn();
          const query = new URLSearchParams({
            token: next.token,
            refresh: next.refreshToken || '',
            user: JSON.stringify(next.user),
          });
          const deepLink = `skyprep://auth?${query.toString()}`;
          setStatus('Returning to SkyPrep…');
          setManualLink(deepLink);
          window.location.replace(`intent://auth?${query.toString()}#Intent;scheme=skyprep;package=com.skyprep.app;end`);
          return;
        }
        if (returnTo) {
          clearGoogleReturn();
          returnTo.searchParams.set('skyprep_token', next.token);
          if (next.refreshToken) returnTo.searchParams.set('skyprep_refresh', next.refreshToken);
          returnTo.searchParams.set('skyprep_user', JSON.stringify(next.user));
          window.location.replace(returnTo.toString());
          return;
        }
        clearGoogleReturn();
        saveSession(next);
        window.location.replace(`${window.location.origin}${window.location.pathname}`);
      } catch (error) {
        doneRef.current = false;
        if (cancelled) return;
        setStatus(error instanceof Error ? error.message : 'Google sign-in did not complete.');
        setFailed(true);
      }
    };

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') void finish(session);
    });

    const hasCode = params.has('code');
    void supabase.auth.getSession().then(({ data: current }) => {
      if (current.session) {
        void finish(current.session);
        return;
      }
      if (hasCode) {
        setStatus('Completing sign-in…');
        timer = window.setTimeout(() => {
          if (!doneRef.current && !cancelled) {
            setStatus('Google sign-in did not complete. Close this tab and try again.');
            setFailed(true);
          }
        }, 12_000);
        return;
      }
      if (startedRef.current) return;
      startedRef.current = true;
      // Always return to the hosted app root. Native and desktop return targets
      // travel in localStorage, so the OAuth callback only needs the root URL
      // that is already allowed in Supabase Auth.
      const callback = new URL(`${window.location.origin}${window.location.pathname}`);
      void startGoogleOAuth(callback.toString()).catch((error) => {
        if (cancelled) return;
        setStatus(error instanceof Error ? error.message : 'Could not open Google sign-in.');
        setFailed(true);
      });
    });

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      data.subscription.unsubscribe();
    };
  }, []);

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: 'linear-gradient(160deg,#eaf8ff,#d8f1ff 50%,#f4fcff)' }}>
      <div style={{ width: 'min(420px,100%)', textAlign: 'center', padding: '38px 30px', borderRadius: 24, background: 'rgba(255,255,255,.95)', border: '1px solid rgba(14,165,233,.16)', boxShadow: '0 24px 70px rgba(13,80,120,.14)', color: '#0d3550' }}>
        <span style={{ display: 'inline-grid', placeItems: 'center', width: 54, height: 54, borderRadius: 17, background: '#0ea5e9', color: '#fff', marginBottom: 16 }}>
          <Cloud size={26} />
        </span>
        <h1 style={{ margin: '0 0 8px', fontSize: 24, letterSpacing: '-.03em' }}>SkyPrep</h1>
        <p style={{ margin: 0, color: '#4b7188', lineHeight: 1.55 }}>{status}</p>
        {!failed && <LoaderCircle size={20} className="spin" style={{ marginTop: 18, color: '#0ea5e9' }} />}
        {manualLink && (
          <a
            href={manualLink}
            style={{ display: 'inline-block', marginTop: 18, border: 0, borderRadius: 12, background: '#0ea5e9', color: '#fff', fontWeight: 700, padding: '11px 18px', textDecoration: 'none' }}
          >
            Open SkyPrep
          </a>
        )}
        {manualLink && <p style={{ margin: '12px 0 0', color: '#4b7188', fontSize: 12 }}>If the app did not open automatically, tap the button above.</p>}
        {failed && (
          <button type="button" onClick={() => window.location.reload()} style={{ marginTop: 18, border: 0, borderRadius: 12, background: '#0ea5e9', color: '#fff', fontWeight: 700, padding: '11px 18px', cursor: 'pointer' }}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
