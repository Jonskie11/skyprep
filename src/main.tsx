import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GoogleAuthLauncher } from './pages/GoogleAuthLauncher';
import { googleNativeRequested, storedGoogleReturn } from './lib/googleAuthReturn';
import { unlockAudioPlayback } from './lib/audioUnlock';
import './styles.css';

window.addEventListener('pointerdown', () => { void unlockAudioPlayback(); }, { once: true, capture: true });

const params = new URLSearchParams(window.location.search);
const oauthResult = params.has('code') || params.has('error') || params.has('error_description');
const googleAuth = params.get('auth') === 'google'
  || (oauthResult && (Boolean(storedGoogleReturn()) || googleNativeRequested()));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {googleAuth ? <GoogleAuthLauncher /> : <App />}
    </ErrorBoundary>
  </StrictMode>
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' }).then((registration) => {
      registration.update().catch(() => {});
    }).catch(() => {
      // Offline caching is a progressive enhancement; the app still works online.
    });
  });
}
