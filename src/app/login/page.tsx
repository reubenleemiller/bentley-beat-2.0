'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { Icon, Spinner } from '@/components/icons';
import { SiteBrand, useSiteSettings } from '@/components/site-settings';
import { LegalLinks } from '@/components/legal-links';

type ApiResult = { ok: boolean; status: number; data: { error?: string; code?: string; verificationRequired?: boolean; email?: string } };

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void;
          renderButton: (element: HTMLElement, options: { type: 'standard'; theme: 'outline'; size: 'large'; text: 'signin_with' | 'signup_with'; shape: 'rectangular'; width: number }) => void;
        };
      };
    };
  }
}

export default function LoginPage() {
  const site = useSiteSettings();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false); const [forgotBusy, setForgotBusy] = useState(false); const [showResend, setShowResend] = useState(false); const [showForgot, setShowForgot] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false); const [googleClientId, setGoogleClientId] = useState(''); const [googleCredential, setGoogleCredential] = useState(''); const [googleLinkRequired, setGoogleLinkRequired] = useState(false);
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const googleCallbackRef = useRef<(credential: string) => void>(() => {});
  useEffect(() => { const params = new URLSearchParams(window.location.search); if (params.get('verified') === '1') setNotice('Your email is verified. You can sign in now.'); if (params.get('reset') === '1') setNotice('Your password was reset. You can sign in now.'); if (params.get('error')) setError(params.get('error') === 'expired_verification' ? 'That verification link is invalid or has expired.' : 'That verification link is not valid.'); window.dispatchEvent(new Event('staffroom-screen-ready')); }, []);
  useEffect(() => { void fetch('/api/auth/google').then((response) => response.json()).then((config: { enabled?: boolean; clientId?: string }) => { if (config.enabled && config.clientId) { setGoogleEnabled(true); setGoogleClientId(config.clientId); } }).catch(() => undefined); }, []);
  useEffect(() => {
    if (!googleEnabled || !googleClientId || googleLinkRequired || !googleButtonRef.current) return;
    const renderButton = () => {
      if (!window.google?.accounts || !googleButtonRef.current) return;
      googleButtonRef.current.replaceChildren();
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (response) => googleCallbackRef.current(response.credential),
      });
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: mode === 'login' ? 'signin_with' : 'signup_with',
        shape: 'rectangular',
        width: Math.min(googleButtonRef.current.clientWidth, 370),
      });
    };
    const existingScript = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
    if (window.google?.accounts) renderButton();
    else if (existingScript) existingScript.addEventListener('load', renderButton);
    else {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.googleIdentity = 'true';
      script.addEventListener('load', renderButton);
      document.head.appendChild(script);
    }
    return () => existingScript?.removeEventListener('load', renderButton);
  }, [googleEnabled, googleClientId, googleLinkRequired, mode]);

  async function submitGoogle(credential: string) {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await request('/api/auth/google', { credential, intent: mode });
      if (result.data.code === 'ACCOUNT_LINK_REQUIRED') {
        setGoogleCredential(credential); setGoogleLinkRequired(true); setEmail(result.data.email || ''); setPassword('');
        setShowForgot(false); setShowResend(false);
        setNotice('This Google email belongs to an existing account. Enter its password below to link Google securely.');
        return;
      }
      if (!result.ok) { setError(result.data.error || 'Unable to sign in with Google.'); return; }
      window.location.href = '/';
    } finally { setBusy(false); }
  }
  googleCallbackRef.current = (credential) => { void submitGoogle(credential); };

  async function request(endpoint: string, payload: Record<string, string>): Promise<ApiResult> {
    const controller = new AbortController(); const timeout = window.setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal });
      const text = await response.text(); let data: ApiResult['data'] = {};
      try { data = text ? JSON.parse(text) : {}; } catch { data = { error: `The server returned HTTP ${response.status} without a JSON error.` }; }
      return { ok: response.ok, status: response.status, data };
    } catch (caught) { return { ok: false, status: 0, data: { error: caught instanceof DOMException && caught.name === 'AbortError' ? 'The server took too long to respond. Check the Netlify function logs and try again.' : 'Could not reach the server. Check your connection and try again.' } }; }
    finally { window.clearTimeout(timeout); }
  }

  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); setNotice(''); setShowResend(false); try { const result = googleLinkRequired ? await request('/api/auth/google', { credential: googleCredential, intent: mode, password }) : await request(mode === 'login' ? '/api/auth/login' : '/api/auth/register', mode === 'login' ? { email, password } : { name, email, password }); if (!result.ok) { setError(result.data.error || `Request failed${result.status ? ` (HTTP ${result.status})` : ''}.`); setShowResend(result.data.code === 'EMAIL_NOT_VERIFIED'); return; } if (googleLinkRequired || mode === 'login') window.location.href = '/'; else { setNotice(`Check ${email} for a verification link before signing in.`); setMode('login'); setShowResend(true); } } finally { setBusy(false); } }
  async function resend() { setBusy(true); setError(''); setNotice(''); try { const result = await request('/api/auth/resend-verification', { email }); setNotice(result.data.error || 'If that account is waiting for verification, a new email has been sent.'); } finally { setBusy(false); } }
  async function requestPasswordReset() { if (!email.trim()) { setError('Enter your school email first.'); return; } setForgotBusy(true); setError(''); setNotice(''); try { const result = await request('/api/auth/forgot-password', { email }); if (!result.ok) { setError(result.data.error || 'Unable to request a password reset.'); return; } setShowForgot(false); setNotice('If an account exists for that email, a password reset link has been sent.'); } finally { setForgotBusy(false); } }
  return <main className="auth-page"><div className="auth-card"><SiteBrand settings={site} className="login-brand" /><div className="panel auth-card-panel"><div className="auth-heading"><p className="eyebrow">Staff-only workspace</p><h1>{mode === 'login' ? 'Welcome back' : `Join ${site.name}`}</h1><p>{mode === 'login' ? `Sign in to continue to ${site.name}.` : `Create an account with your approved school email for ${site.name}.`}</p></div>{googleEnabled && !googleLinkRequired && <div className="auth-google"><div className="auth-google-widget" ref={googleButtonRef} /><div className="auth-divider"><span>or continue with email</span></div></div>}<form onSubmit={submit}>{mode === 'register' && !googleLinkRequired && <div className="form-group"><label className="form-label" htmlFor="name">Full name</label><input className="form-input" id="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" required /></div>}<div className="form-group"><label className="form-label" htmlFor="email">School email</label><input className="form-input" id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@school.org" readOnly={googleLinkRequired} required /></div><div className="form-group"><label className="form-label" htmlFor="password">{googleLinkRequired ? 'Existing account password' : 'Password'}</label><input className="form-input" id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={googleLinkRequired ? 'Your existing password' : mode === 'register' ? 'At least 10 characters' : 'Your password'} minLength={googleLinkRequired ? 1 : mode === 'register' ? 10 : 1} required /></div>{mode === 'login' && !googleLinkRequired && <button type="button" className="panel-link auth-forgot-link" onClick={() => { setShowForgot((current) => !current); setError(''); setNotice(''); }}>{showForgot ? 'Cancel password reset' : 'Forgot password?'}</button>}{error && <p className="auth-error">{error}</p>}{notice && <p className="auth-notice">{notice}</p>}<button className={`primary-btn ${busy ? 'button-loading' : ''}`} style={{ width: '100%', justifyContent: 'center', marginTop: 5 }} disabled={busy}><span className="button-label">{googleLinkRequired ? 'Link account and sign in' : mode === 'login' ? 'Sign in' : 'Create account'}</span><Icon name="arrow" size={13} />{busy && <Spinner />}</button></form>{showForgot && mode === 'login' && <div className="auth-forgot"><p>Enter your school email and we’ll send you a secure reset link.</p><input className="form-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@school.org" aria-label="Password reset email" /><button type="button" className={`secondary-btn ${forgotBusy ? 'button-loading' : ''}`} onClick={() => void requestPasswordReset()} disabled={forgotBusy}><span className="button-label">Send reset link</span>{forgotBusy && <Spinner />}</button></div>}{showResend && <button className="panel-link" style={{ display: 'block', margin: '14px auto 0' }} onClick={resend} disabled={busy}>Resend verification email</button>}{googleLinkRequired && <button type="button" className="panel-link" style={{ display: 'block', margin: '14px auto 0' }} onClick={() => { setGoogleCredential(''); setGoogleLinkRequired(false); setPassword(''); setNotice(''); setError(''); }}>Cancel Google linking</button>}<div className="auth-switch">{mode === 'login' ? `New to ${site.name}?` : 'Already have an account?'} <button className="panel-link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setNotice(''); setShowResend(false); setShowForgot(false); setGoogleCredential(''); setGoogleLinkRequired(false); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></div></div><p className="auth-footnote">Your school controls who can join. <a className="panel-link" href="/about.html">About {site.name}</a></p><LegalLinks className="auth-legal-links" /></div></main>;
}
