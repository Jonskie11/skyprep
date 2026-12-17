import { session } from '../storage.js';
import { useEffect, useRef, useState } from 'react';
import { Cloud, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { api, GOOGLE_CLIENT_ID, SUPABASE_KEY, SUPABASE_URL, getServerConfig, setToken } from '../api.js';
import { getSupabaseClient } from '../supabase.js';

export function Auth({ onSignedIn }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const googleRef = useRef(null);
  const [clientId, setClientId] = useState(GOOGLE_CLIENT_ID);
  const [supabaseConfig, setSupabaseConfig] = useState(
    SUPABASE_URL && SUPABASE_KEY ? { url: SUPABASE_URL, key: SUPABASE_KEY } : null
  );
  const [googleBusy, setGoogleBusy] = useState(false);
  const embedded = typeof window !== 'undefined' && window.self !== window.top;

  useEffect(() => {
    let cancelled = false;
    getServerConfig().then((config) => {
      if (cancelled) return;
      if (!GOOGLE_CLIENT_ID && config?.googleClientId) setClientId(config.googleClientId);
      if (config?.supabaseUrl && config?.supabaseKey) {
        setSupabaseConfig({ url: config.supabaseUrl, key: config.supabaseKey });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!supabaseConfig) return undefined;
    const client = getSupabaseClient(supabaseConfig.url, supabaseConfig.key);
    if (!client) return undefined;
    let active = true;
    let exchanging = false;

    const cleanCallbackUrl = () => {
      const url = new URL(window.location.href);
      for (const key of ['code', 'state', 'error', 'error_code', 'error_description']) {
        url.searchParams.delete(key);
      }
      url.hash = '';
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    };

    const finish = async (session) => {
      if (!active || !session?.access_token || exchanging) return;
      exchanging = true;
      setGoogleBusy(true);
      setError('');
      try {
        const result = await api('/api/auth/supabase', {
          body: { accessToken: session.access_token },
          token: '',
        });
        setToken(result.token);
        onSignedIn(result.user, result.token);
        cleanCallbackUrl();
        await client.auth.signOut({ scope: 'local' }).catch(() => {});
      } catch (err) {
        setError(err.message);
      } finally {
        exchanging = false;
        if (active) setGoogleBusy(false);
      }
    };

    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) void finish(session);
    });

    const params = new URLSearchParams(window.location.search);
    const hasOAuthCallback = params.has('code') || window.location.hash.includes('access_token=');
    if (hasOAuthCallback) {
      client.auth.getSession().then(({ data }) => {
        if (data.session) void finish(data.session);
      });
    }

    const oauthError = params.get('error_description') || params.get('error');
    if (oauthError) {
      setError(decodeURIComponent(oauthError.replace(/\+/g, ' ')));
      cleanCallbackUrl();
    }

    return () => {
      active = false;
      listener?.subscription?.unsubscribe();
    };
  }, [supabaseConfig, onSignedIn]);

  useEffect(() => {
    if (!clientId || supabaseConfig) return;
    let cancelled = false;
    const mount = () => {
      if (cancelled || !window.google?.accounts?.id || !googleRef.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        auto_select: false,
        callback: async ({ credential }) => {
          setError('');
          setBusy(true);
          try {
            const result = await api('/api/auth/google', { body: { credential }, token: '' });
            setToken(result.token);
            onSignedIn(result.user, result.token);
          } catch (err) {
            setError(err.message);
          } finally {
            setBusy(false);
          }
        },
      });
      window.google.accounts.id.renderButton(googleRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        width: 320,
      });
    };
    mount();
    const timer = window.setInterval(() => {
      if (window.google?.accounts?.id) {
        mount();
        window.clearInterval(timer);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [clientId, onSignedIn]);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const path = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const body = mode === 'register' ? { name, email, password } : { email, password };
      const result = await api(path, { body, token: '' });
      setToken(result.token);
      onSignedIn(result.user, result.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const startSupabaseGoogle = async () => {
    if (!supabaseConfig) return;
    setError('');
    setGoogleBusy(true);
    if (embedded) {
      const url = new URL(window.location.origin);
      url.searchParams.set('connect', 'skyprep');
      url.searchParams.set('auto', 'google');
      url.searchParams.set('popup', '1');
      url.searchParams.set('opener', window.location.origin);
      const popup = window.open(url.toString(), 'skychat-google', 'popup=yes,width=480,height=760');
      if (!popup) {
        setError('Allow popups for SkyChat, then try Google again.');
        setGoogleBusy(false);
        return;
      }
      const timer = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(timer);
          setGoogleBusy(false);
        }
      }, 900);
      return;
    }
    const client = getSupabaseClient(supabaseConfig.url, supabaseConfig.key);
    if (!client) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('connect') === 'skyprep') session.setItem('skychat.connect', 'skyprep');
    if (params.get('native') === '1') session.setItem('skychat.native', '1');
    const opener = params.get('opener') || (document.referrer ? new URL(document.referrer).origin : '');
    if (opener) session.setItem('skychat.opener', opener);
    if (params.get('return')) session.setItem('skychat.return', params.get('return'));
    await client.auth.signOut({ scope: 'local' }).catch(() => {});
    const { error: oauthError } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (oauthError) {
      setError(oauthError.message);
      setGoogleBusy(false);
    }
  };

  const autoGoogle = new URLSearchParams(window.location.search).get('auto') === 'google';
  useEffect(() => {
    if (!supabaseConfig || !autoGoogle) return;
    void startSupabaseGoogle();
  }, [supabaseConfig, autoGoogle]);

  return (
    <main className={`auth-page${embedded ? ' embedded' : ''}`}>
      <div className="auth-glow auth-glow-a" />
      <div className="auth-glow auth-glow-b" />
      <section className="auth-card">
        <div className="brand">
          <span className="brand-mark"><Cloud size={28} /></span>
          <div>
            <div className="brand-name">SkyChat</div>
            <div className="brand-sub">SkyPrep messenger</div>
          </div>
        </div>
        <h1>{mode === 'login' ? 'Welcome back.' : 'Make your account.'}</h1>
        <p className="auth-lead">
          A calm, private place for the two of you to talk, send notes, share reviewers, and call when the day is heavy.
        </p>

        <div className="auth-tabs" role="tablist">
          <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>
            Sign in
          </button>
          <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>
            Create account
          </button>
        </div>

        {supabaseConfig ? (
          <>
            <button type="button" className="google-btn" onClick={() => void startSupabaseGoogle()} disabled={googleBusy}>
              {googleBusy ? <LoaderCircle size={18} className="spin" /> : <GoogleLogo />}
              <span>{googleBusy ? 'Connecting to Google…' : 'Continue with Google'}</span>
            </button>
            {embedded && (
              <p className="google-off" style={{ fontSize: 11, marginTop: 8 }}>
                Google opens in a secure sign-in window, then returns here automatically.
              </p>
            )}
          </>
        ) : clientId ? (
          <>
            <div className="google-wrap">
              <div ref={googleRef} />
            </div>
            {embedded && (
              <p className="google-off" style={{ fontSize: 11 }}>
                Google opens in a secure sign-in window, then returns here automatically.
              </p>
            )}
          </>
        ) : (
          <div className="google-off">
            <span className="google-mark">G</span>
            <span>Google sign-in is ready. Add <code>SUPABASE_URL</code> and <code>SUPABASE_PUBLISHABLE_KEY</code> to the SkyChat server to enable it.</span>
          </div>
        )}

        <div className="auth-divider"><span>or use email</span></div>

        <form onSubmit={submit} className="stack-3">
          {mode === 'register' && (
            <label className="field">
              <span className="label"><UserRound size={13} /> Your name</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Her name or your name" autoComplete="name" />
            </label>
          )}
          <label className="field">
            <span className="label"><Mail size={13} /> Email</span>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
          </label>
          <label className="field">
            <span className="label"><LockKeyhole size={13} /> Password</span>
            <span className="input-secret">
              <input
                className="input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              />
              <button type="button" className="secret-toggle" onClick={() => setShowPassword((v) => !v)} aria-label="Show password">
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
          </label>
          {error && <div className="error-text">{error}</div>}
          <button className="btn btn-primary btn-wide" disabled={busy}>
            {busy ? <LoaderCircle size={17} className="spin" /> : null}
            {busy ? 'One moment…' : mode === 'login' ? 'Sign in to SkyChat' : 'Create my account'}
          </button>
        </form>

        <p className="tiny muted auth-foot">
          Passwords are hashed with scrypt. Chats and files live in the SkyChat database you control.
        </p>
      </section>
    </main>
  );
}

function GoogleLogo() {
  return (
    <svg className="google-logo" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.06H12v3.9h5.38a4.6 4.6 0 0 1-2 3.02v2.53h3.24c1.9-1.75 2.98-4.33 2.98-7.39Z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.38l-3.24-2.53c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.6-4.12H3.06v2.6A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.4 13.93a6 6 0 0 1 0-3.86v-2.6H3.06a10 10 0 0 0 0 9.06l3.34-2.6Z" />
      <path fill="#EA4335" d="M12 5.95c1.47 0 2.8.5 3.84 1.5l2.88-2.88A9.65 9.65 0 0 0 12 2a10 10 0 0 0-8.94 5.47l3.34 2.6C7.2 7.71 9.4 5.95 12 5.95Z" />
    </svg>
  );
}
