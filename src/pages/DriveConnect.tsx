import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, CloudUpload, Loader2, RefreshCw } from 'lucide-react';
import { connectGoogleDrive } from '../lib/studySync';

export function DriveConnect() {
  const [params] = useSearchParams();
  const native = params.get('native') === '1';
  const [status, setStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [message, setMessage] = useState('');
  const started = useRef(false);

  const connect = async () => {
    setStatus('connecting');
    setMessage('');
    try {
      const connection = await connectGoogleDrive();
      setStatus('connected');
      if (native) {
        const payload = encodeURIComponent(JSON.stringify(connection));
        window.location.href = `skyprep://drive-connected?connection=${payload}`;
        return;
      }
      try {
        window.opener?.postMessage({ type: 'skyprep:drive', connected: true }, window.location.origin);
      } catch {
        // The opener may be unavailable; the connection is already saved.
      }
      window.setTimeout(() => window.close(), 1200);
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : 'Google Drive could not be connected.');
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void connect();
  }, []);

  return (
    <div className="page">
      <div className="card card-pad stack stack-4" style={{ maxWidth: 480, margin: '8vh auto', textAlign: 'center' }}>
        <div className="splash-logo" style={{ margin: '0 auto' }}>
          <CloudUpload size={34} />
        </div>
        <div className="stack stack-1">
          <h1 className="page-title" style={{ fontSize: 24 }}>
            {status === 'connected' ? 'Google Drive connected' : 'Connect Google Drive'}
          </h1>
          <p className="small muted" style={{ margin: 0, lineHeight: 1.6 }}>
            {status === 'connected'
              ? 'Your reviewer files will now back up to the SkyPrep folder in your Google Drive.'
              : 'SkyPrep only asks for permission to create and manage its own files in your Drive.'}
          </p>
        </div>

        {status === 'connecting' && (
          <div className="row gap-8" style={{ justifyContent: 'center' }}>
            <Loader2 size={18} className="spin" />
            <span className="small muted">Waiting for Google…</span>
          </div>
        )}

        {status === 'connected' && (
          <div className="banner" style={{ justifyContent: 'center' }}>
            <CheckCircle2 size={17} style={{ color: 'var(--accent)' }} />
            <span>You can close this window and return to SkyPrep.</span>
          </div>
        )}

        {status === 'error' && (
          <div className="stack stack-3">
            <div className="banner warn" style={{ alignItems: 'flex-start' }}>
              <AlertCircle size={17} style={{ flex: 'none', marginTop: 1 }} />
              <span>{message}</span>
            </div>
            <div className="row gap-8" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={() => void connect()}>
                <RefreshCw size={15} /> Try again
              </button>
              <Link className="btn btn-ghost" to="/library">
                Back to SkyPrep
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
