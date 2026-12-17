import { useEffect, useRef, useState } from 'react';
import { Delete, Fingerprint, KeyRound, LoaderCircle, LockKeyhole, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  canUseBiometrics,
  clearBiometric,
  clearPin,
  clearTrustedDevice,
  createPin,
  getSecurityQuestion,
  hasBiometric,
  hasPin,
  isTrustedDevice,
  registerBiometric,
  setSecurityQuestion,
  trustDevice,
  verifyBiometric,
  verifyPin,
  verifySecurityAnswer,
} from '../chatPin.js';
import { Avatar } from './Avatar.jsx';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'];
const SECURITY_QUESTIONS = [
  'What is your mother’s maiden name?',
  'What was the name of your first pet?',
  'What city were you born in?',
  'What is your favorite Bible verse?',
  'What was the name of your first school?',
];

function Dots({ value }) {
  return (
    <div className="pin-lock-dots" aria-label={`${value.length} of 4 digits entered`}>
      {[0, 1, 2, 3].map((index) => (
        <span key={index} className={index < value.length ? 'filled' : ''} />
      ))}
    </div>
  );
}

export function PinLock({ user, onUnlock, onSignOut, active = true }) {
  const [stage, setStage] = useState('checking');
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [pendingPin, setPendingPin] = useState('');
  const [question, setQuestion] = useState(SECURITY_QUESTIONS[0]);
  const [answer, setAnswer] = useState('');
  const [resetQuestion, setResetQuestion] = useState('');
  const [recovery, setRecovery] = useState(null);
  const [securityMode, setSecurityMode] = useState('create');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [trust, setTrust] = useState(false);
  const [useBiometric, setUseBiometric] = useState(false);
  const [biometricReady, setBiometricReady] = useState(false);
  const [biometricEnrolled, setBiometricEnrolled] = useState(false);
  const pinRef = useRef('');
  const autoBiometricRef = useRef(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const trusted = await isTrustedDevice(user.id);
      if (!active) return;
      if (trusted) {
        onUnlock();
        return;
      }
      const [exists, bioReady, bioEnrolled] = await Promise.all([
        hasPin(user.id),
        canUseBiometrics(),
        hasBiometric(user.id),
      ]);
      if (!active) return;
      setBiometricReady(bioReady);
      setBiometricEnrolled(bioEnrolled);
      setStage(exists ? 'unlock' : 'create');
    })().catch(() => {
      if (active) setStage('create');
    });
    return () => {
      active = false;
    };
  }, [user.id]);

  useEffect(() => {
    pinRef.current = '';
    setPin('');
    setError('');
  }, [stage]);

  const clearEntry = () => {
    pinRef.current = '';
    setPin('');
  };

  const finishUnlock = async () => {
    if (trust) await trustDevice(user.id);
    onUnlock();
  };

  const enrollBiometric = async () => {
    if (!useBiometric) return;
    if (!biometricReady) throw new Error('Fingerprint or phone screen-lock unlock is not available on this device.');
    await registerBiometric(user);
    setBiometricEnrolled(true);
  };

  const finishCreate = async (candidate, security) => {
    await enrollBiometric();
    await createPin(user.id, candidate, security);
    setFirstPin('');
    setPendingPin('');
    await finishUnlock();
  };

  const submit = async (candidate) => {
    setBusy(true);
    setError('');
    try {
      if (stage === 'unlock') {
        if (!(await verifyPin(user.id, candidate))) {
          setError('That PIN is not correct. Try again.');
          clearEntry();
          return;
        }
        const savedQuestion = await getSecurityQuestion(user.id);
        if (!savedQuestion) {
          setSecurityMode('upgrade');
          setPendingPin(candidate);
          setAnswer('');
          setStage('security');
          return;
        }
        if (useBiometric) await enrollBiometric();
        await finishUnlock();
        return;
      }
      if (stage === 'create') {
        setFirstPin(candidate);
        setStage('confirm');
        return;
      }
      if (stage === 'confirm') {
        if (candidate !== firstPin) {
          setError('The two PINs do not match. Start again.');
          setFirstPin('');
          setStage('create');
          return;
        }
        if (recovery) {
          await finishCreate(candidate, recovery);
          return;
        }
        setPendingPin(candidate);
        setAnswer('');
        setSecurityMode('create');
        setStage('security');
      }
    } catch (err) {
      setError(err.message || 'Could not save the PIN.');
    } finally {
      setBusy(false);
    }
  };

  const press = (key) => {
    if (busy || stage === 'checking' || !['unlock', 'create', 'confirm'].includes(stage)) return;
    setError('');
    if (key === 'clear') {
      clearEntry();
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
    if (next.length === 4) window.setTimeout(() => void submit(next), 80);
  };

  const saveSecurity = async () => {
    const clean = answer.trim();
    if (clean.length < 2) {
      setError('Enter an answer that you will remember.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (securityMode === 'upgrade') {
        await setSecurityQuestion(user.id, question, clean, pendingPin);
        await enrollBiometric();
        await finishUnlock();
      } else {
        if (!pendingPin) throw new Error('The PIN was not saved. Start again.');
        await finishCreate(pendingPin, { question, answer: clean });
      }
    } catch (err) {
      setError(err.message || 'Could not save the recovery question.');
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    setError('');
    try {
      const savedQuestion = await getSecurityQuestion(user.id);
      if (!savedQuestion) {
        setStage('no-recovery');
        return;
      }
      setResetQuestion(savedQuestion);
      setAnswer('');
      setStage('reset');
    } catch (err) {
      setError(err.message || 'Could not load your recovery question.');
    } finally {
      setBusy(false);
    }
  };

  const verifyRecovery = async () => {
    const clean = answer.trim();
    if (clean.length < 2) {
      setError('Enter your answer.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (!(await verifySecurityAnswer(user.id, clean))) {
        setError('That answer is not correct.');
        return;
      }
      setRecovery({ question: resetQuestion, answer: clean });
      setFirstPin('');
      clearEntry();
      setError('');
      setStage('create');
    } catch (err) {
      setError(err.message || 'Could not verify your answer.');
    } finally {
      setBusy(false);
    }
  };

  const unlockWithBiometric = async (automatic = false) => {
    setBusy(true);
    setError('');
    try {
      await verifyBiometric(user.id);
      await finishUnlock();
    } catch (err) {
      setError(
        err.name === 'NotAllowedError'
          ? automatic
            ? 'Fingerprint was cancelled. Tap the fingerprint button below or enter your PIN.'
            : 'Fingerprint or phone unlock was cancelled.'
          : err.message || 'Could not unlock with fingerprint or phone screen lock.'
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!active || autoBiometricRef.current) return;
    if (stage !== 'unlock' || !biometricReady || !biometricEnrolled || busy) return;
    autoBiometricRef.current = true;
    void unlockWithBiometric(true);
  }, [active, stage, biometricReady, biometricEnrolled, busy]);

  const resetBySignout = async () => {
    if (!onSignOut) {
      setError('Sign out of SkyChat and sign in again to reset this PIN.');
      return;
    }
    setBusy(true);
    try {
      await clearPin(user.id);
      await clearTrustedDevice(user.id);
      await clearBiometric(user.id);
      await onSignOut();
    } catch (err) {
      setError(err.message || 'Could not reset the PIN.');
      setBusy(false);
    }
  };

  const title = stage === 'checking'
    ? 'Checking this device'
    : stage === 'unlock'
      ? 'Unlock your chat'
      : stage === 'create'
        ? recovery ? 'Create a new 4-digit PIN' : 'Create a 4-digit PIN'
        : stage === 'confirm'
          ? 'Confirm your PIN'
          : stage === 'security'
            ? securityMode === 'upgrade' ? 'Add a recovery question' : 'Set a recovery question'
            : stage === 'reset'
              ? 'Answer your security question'
              : 'Recovery not set';

  const copy = stage === 'checking'
    ? 'Checking how this chat is protected on this device.'
    : stage === 'unlock'
      ? 'Unlock with fingerprint or phone screen lock, or enter your PIN below.'
      : stage === 'create'
        ? recovery
          ? 'Your answer was verified. Create a new PIN to finish the reset.'
          : 'Choose four digits you will remember. Next you will add a recovery question.'
        : stage === 'confirm'
          ? 'Enter the same four digits again.'
          : stage === 'security'
            ? securityMode === 'upgrade'
              ? 'Add a question only you can answer. It lets you reset your PIN without losing your chat.'
              : 'Choose a question only you can answer. You will need it if you forget your PIN.'
            : stage === 'reset'
              ? 'Answer correctly to create a new PIN. Messages stay on the server.'
              : 'This PIN has no recovery question. Sign out and sign back in to reset it.';

  return (
    <div className="pin-lock-page">
      <div className="pin-lock-card">
        <div className="pin-lock-brand">
          <span className="pin-lock-icon"><LockKeyhole size={25} /></span>
          <div>
            <strong>SkyChat</strong>
            <small>Private study conversations</small>
          </div>
        </div>

        <div className="pin-lock-person">
          <Avatar user={user} size={58} />
          <div>
            <strong>{user.name}</strong>
            <span>{title}</span>
          </div>
        </div>

        <p className="pin-lock-copy">{copy}</p>

        {stage === 'security' && (
          <div className="pin-lock-form">
            <label className="label" htmlFor="pin-security-question">Recovery question</label>
            <select
              id="pin-security-question"
              className="select"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              disabled={busy}
            >
              {SECURITY_QUESTIONS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <label className="label" htmlFor="pin-security-answer">Your answer</label>
            <input
              id="pin-security-answer"
              className="input"
              type="text"
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              placeholder="Type an answer you will remember"
              autoComplete="off"
              disabled={busy}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void saveSecurity();
              }}
            />
            {error && <div className="pin-lock-error">{error}</div>}
            <button type="button" className="btn btn-primary pin-lock-submit" onClick={() => void saveSecurity()} disabled={busy}>
              {busy ? <><LoaderCircle size={15} className="spin" /> Saving…</> : <><ShieldCheck size={15} /> Save recovery question</>}
            </button>
          </div>
        )}

        {stage === 'reset' && (
          <div className="pin-lock-form">
            <div className="pin-lock-question">{resetQuestion}</div>
            <label className="label" htmlFor="pin-reset-answer">Your answer</label>
            <input
              id="pin-reset-answer"
              className="input"
              type="text"
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              placeholder="Type your answer"
              autoComplete="off"
              disabled={busy}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void verifyRecovery();
              }}
            />
            {error && <div className="pin-lock-error">{error}</div>}
            <button type="button" className="btn btn-primary pin-lock-submit" onClick={() => void verifyRecovery()} disabled={busy}>
              {busy ? <><LoaderCircle size={15} className="spin" /> Checking…</> : <><KeyRound size={15} /> Verify answer</>}
            </button>
            <button type="button" className="pin-lock-link" onClick={() => { setError(''); setStage('unlock'); }}>
              Back to PIN entry
            </button>
          </div>
        )}

        {stage === 'no-recovery' && (
          <div className="pin-lock-form">
            <p className="pin-lock-warning">
              For security, a PIN without a recovery question cannot be reset from here.
            </p>
            {error && <div className="pin-lock-error">{error}</div>}
            <button type="button" className="btn btn-danger pin-lock-submit" onClick={() => void resetBySignout()} disabled={busy}>
              <LockKeyhole size={15} /> Sign out and reset
            </button>
            <button type="button" className="pin-lock-link" onClick={() => { setError(''); setStage('unlock'); }}>
              Back to PIN entry
            </button>
          </div>
        )}

        {['checking', 'unlock', 'create', 'confirm'].includes(stage) && (
          <>
            <Dots value={pin} />
            {stage === 'unlock' && biometricEnrolled && (
              <button type="button" className="pin-lock-biometric" onClick={() => void unlockWithBiometric()} disabled={busy}>
                <Fingerprint size={18} />
                <span>Use fingerprint or phone screen lock</span>
              </button>
            )}
            {stage === 'unlock' && error && <div className="pin-lock-error">{error}</div>}
            <div className="pin-lock-keypad" aria-label="PIN keypad">
              {KEYS.map((key) => (
                <button
                  type="button"
                  key={key}
                  className={`pin-lock-key ${key === 'clear' || key === 'back' ? 'soft' : ''}`}
                  onClick={() => press(key)}
                  disabled={busy || stage === 'checking'}
                  aria-label={key === 'clear' ? 'Clear PIN' : key === 'back' ? 'Delete digit' : `Digit ${key}`}
                >
                  {key === 'clear' ? <RotateCcw size={17} /> : key === 'back' ? <Delete size={19} /> : key}
                </button>
              ))}
            </div>
          </>
        )}

        {['unlock', 'create', 'confirm', 'security'].includes(stage) && (
          <label className="pin-lock-trust">
            <input type="checkbox" checked={trust} onChange={(event) => setTrust(event.target.checked)} />
            <span>Keep this chat unlocked on this device until I lock or sign out</span>
          </label>
        )}

        {biometricReady && !biometricEnrolled && ['unlock', 'create', 'confirm', 'security'].includes(stage) && (
          <label className="pin-lock-trust">
            <input type="checkbox" checked={useBiometric} onChange={(event) => setUseBiometric(event.target.checked)} />
            <Fingerprint size={14} />
            <span>Use fingerprint or phone screen lock next time</span>
          </label>
        )}

        <div className="pin-lock-foot">
          {busy || stage === 'checking' ? (
            <span className="row gap-6 tiny muted"><LoaderCircle size={14} className="spin" /> Checking…</span>
          ) : (
            <span className="row gap-6 tiny muted"><ShieldCheck size={14} /> PIN + recovery question + device unlock</span>
          )}
          {stage === 'unlock' && (
            <button type="button" className="pin-lock-reset" onClick={() => void reset()}>Forgot PIN?</button>
          )}
        </div>
      </div>
    </div>
  );
}
