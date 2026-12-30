import { useEffect, useState, type ReactNode } from 'react';
import { Offline, requestCode, signIn, verifyCode, whoAmI } from '../lib/auth';
import { setOwner, syncNow } from '../lib/storage';
import { Buddy } from './Buddy';
import { Net } from './Net';
import { COUNTRIES } from '../data/countries';
import { CountryPicker } from './CountryPicker';

// Hands the password to the browser's own manager, which asks before saving it. The app keeps no copy.
async function offerToSave(email: string, password: string) {
  const Credential = (window as unknown as { PasswordCredential?: new (d: { id: string; password: string }) => Credential }).PasswordCredential;
  try { if (Credential) await navigator.credentials.store(new Credential({ id: email, password })); } catch { /* the browser said no */ }
}

// The splash is drawn once, in index.html; read it before React takes the page over.
const SPLASH = document.querySelector('.boot')?.innerHTML ?? '';

type Step = 'login' | 'register' | 'code';
const EMPTY = { email: '', password: '', age: '', gender: '', phone: '', country: 'MA' };

/** Shows the sign-in pages until the server says who this is. */
export function AuthGate({ children }: { children: (email: string) => ReactNode }) {
  const [state, setState] = useState<'checking' | 'offline' | 'out' | string>('checking');
  const [step, setStep] = useState<Step>('login');
  const [form, setForm] = useState(EMPTY);
  // Browsers fill saved sign-ins as soon as a page opens, but leave read-only boxes alone.
  // A box opens when it is clicked, and the browser then offers what it saved.
  const [touched, setTouched] = useState(false);
  const wake = () => setTouched(true);
  useEffect(() => { try { localStorage.removeItem('abou.email'); } catch { /* storage blocked */ } }, []);
  const [code, setCode] = useState('');
  const [byEmail, setByEmail] = useState(true);
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  // The chats of this account are fetched before the app opens, so it starts with them.
  // A fresh sign-in gets a short welcome: the logo covers the page, then opens onto the app.
  const [veil, setVeil] = useState<'' | 'in' | 'out'>('');
  // The splash of index.html stays until we know what to show.
  const [boot, setBoot] = useState<'' | 'in' | 'out'>('in');
  const reveal = () => setTimeout(() => setBoot((b) => (b === 'in' ? 'out' : b)), Math.max(0, 500 - performance.now()));
  useEffect(() => {
    if (boot !== 'out') return;
    const t = setTimeout(() => setBoot(''), 650);
    return () => clearTimeout(t);
  }, [boot]);
  const enter = (who: string, fresh = false) => {
    setOwner(who);
    if (fresh) setVeil('in');
    const shown = new Promise((done) => setTimeout(done, fresh ? 1600 : 0));
    void Promise.allSettled([syncNow(), shown]).then(() => {
      setState(who);
      if (fresh) setVeil('out');
      reveal();
    });
  };
  // A timer, not an animation event: with reduced motion there is no animation to end.
  useEffect(() => {
    if (veil !== 'out') return;
    const t = setTimeout(() => setVeil(''), 750);
    return () => clearTimeout(t);
  }, [veil]);
  const set = (name: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [name]: e.target.value }));
  const go = (next: Step) => { setStep(next); setError(''); setNote(''); setCode(''); setTouched(false); };
  // Changing between sign in and sign up starts with empty boxes.
  const swap = (next: Step) => { if (step !== 'code') setForm(EMPTY); go(next); };

  useEffect(() => {
    if (state !== 'checking' && state !== 'offline') return;
    const t = setTimeout(() => {
      whoAmI().then((who) => {
        if (who) return enter(who);
        setState('out');
        reveal();
      }).catch(() => { setState('offline'); reveal(); });
    }, state === 'offline' ? 3000 : 0);
    return () => clearTimeout(t);
  });

  const dial = COUNTRIES.find(([iso]) => iso === form.country)?.[2] ?? '+212';

  const run = (job: Promise<unknown>) => {
    setBusy(true);
    setError('');
    setNote('');
    job.catch((err: Error) => (err instanceof Offline ? setState('offline') : setError(err.message))).finally(() => setBusy(false));
  };
  const askCode = () => requestCode({ ...form, phone: dial + form.phone.replace(/\D/g, '').replace(/^0+/, '') }).then((r) => { setByEmail(r.byEmail); setCode(''); setStep('code'); });

  const welcome = veil && (
    <div className={`veil ${veil}`} aria-hidden dangerouslySetInnerHTML={{ __html: SPLASH }} />
  );
  const splash = boot && (
    <div className={`boot ${boot}`} aria-hidden dangerouslySetInnerHTML={{ __html: SPLASH }} />
  );
  if (state.includes('@')) return <>{children(state)}{welcome}{splash}</>;

  return (
    <>
    <main className="auth">
      <Net />
      <div className={`auth-card step-${step}`} key={step}>
        <Buddy peek={show} sad={Boolean(error)} busy={busy || state !== 'out'} />
        <h1 className="buddy-name">elbo <b>ai</b></h1>
        <div className="tagline" aria-hidden><span>Ask anything.</span><span>Write clean code.</span><span>Imagine a picture.</span></div>
        {state !== 'out' ? <p role="status">{state === 'offline' ? 'Waiting for the server…' : 'Loading…'}</p> : (
          <form onSubmit={(e) => {
            e.preventDefault();
            if (step === 'login') run(signIn(form.email, form.password).then((who) => { void offerToSave(who, form.password); enter(who, true); }));
            else if (step === 'register') run(askCode());
            else run(verifyCode(form.email, code).then(() => {
              setForm((f) => ({ ...EMPTY, email: f.email }));
              go('login');
              setNote('Account created. Sign in with your password.');
            }));
          }}>
            <p>{step === 'login' ? 'Welcome back' : step === 'register' ? 'Create your account' : 'Check your code'}</p>
            {step === 'code' ? (
              <>
                <p className="hint">{byEmail ? <>We sent a 6-digit code to <b>{form.email}</b>. Look in spam too.</> : <>Email is not set up yet: the code is written in the <b>server window</b>.</>}</p>
                <div className="otp">
                  <input aria-label="Verification code" autoFocus inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                  {Array.from({ length: 6 }, (_, i) => <span key={i} aria-hidden className={code[i] ? 'full' : i === code.length ? 'next' : ''}>{code[i]}</span>)}
                </div>
              </>
            ) : (
              <>
                <label>Email<input type="email" name="email" required readOnly={!touched} onFocus={wake} onPointerDown={wake} autoComplete="username" value={form.email} onChange={set('email')} /></label>
                <label>Password
                  <span className="secret">
                    <input type={show ? 'text' : 'password'} name="password" required readOnly={!touched} onFocus={wake} onPointerDown={wake} minLength={step === 'register' ? 8 : undefined} maxLength={128}
                      autoComplete={step === 'register' ? 'new-password' : 'current-password'} value={form.password} onChange={set('password')} />
                    <button type="button" className="link" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
                  </span>
                </label>
              </>
            )}
            {step === 'register' && (
              <>
                <label>Age
                  <input inputMode="numeric" required pattern="1[3-9]|[2-9][0-9]|1[01][0-9]|120" title="An age from 13 to 120"
                    value={form.age} onChange={(e) => setForm((f) => ({ ...f, age: e.target.value.replace(/\D/g, '').slice(0, 3) }))} />
                </label>
                <fieldset className="gender">
                  <legend>Gender</legend>
                  {([['male', '♂', 'Male'], ['female', '♀', 'Female'], ['unspecified', '–', 'Rather not say']] as const).map(([value, sign, label]) => (
                    <label key={value}>
                      <input type="radio" name="gender" required value={value} checked={form.gender === value} onChange={set('gender')} />
                      <b aria-hidden>{sign}</b><span>{label}</span>
                    </label>
                  ))}
                </fieldset>
                <div className="field">
                  <label htmlFor="phone">Phone number</label>
                  <span className="phone">
                    <CountryPicker value={form.country} onChange={(country) => setForm((f) => ({ ...f, country }))} />
                    <input id="phone" type="tel" required autoComplete="tel-national" pattern="[0-9 ]{6,15}" value={form.phone} onChange={set('phone')} />
                  </span>
                </div>
              </>
            )}
            {error && <p className="auth-error" role="alert">{error}</p>}
            {note && <p className="hint" role="status">{note}</p>}
            <button className="btn primary" disabled={busy || (step === 'code' && code.length < 6)}>
              {busy ? <span className="dots" aria-label="Working"><i /><i /><i /></span> : step === 'login' ? 'Sign in' : step === 'register' ? 'Send me the code' : 'Create account'}
            </button>
            {step === 'code' && (
              <button type="button" className="link" disabled={busy} onClick={() => run(askCode().then(() => setNote('A new code is on its way.')))}>Send a new code</button>
            )}
            <button type="button" className="link" onClick={() => swap(step === 'login' ? 'register' : step === 'register' ? 'login' : 'register')}>
              {step === 'login' ? 'New here? Create an account' : step === 'register' ? 'I already have an account' : '‹ Change my details'}
            </button>
          </form>
        )}
      </div>
    </main>
    {welcome}
    {splash}
    </>
  );
}
