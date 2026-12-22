'use client';

import { useEffect, useState } from 'react';
import { Icon, Spinner } from '@/components/icons';
import { SiteBrand, useSiteSettings } from '@/components/site-settings';

export default function ResetPasswordPage() {
  const site = useSiteSettings();
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setToken(new URLSearchParams(window.location.search).get('token') || ''); }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!token) { setError('This password reset link is missing or invalid.'); return; }
    if (password !== confirmation) { setError('Passwords do not match.'); return; }
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/auth/reset-password', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, password }) });
      const data = await response.json();
      if (!response.ok) { setError(data.error || 'Unable to reset your password.'); return; }
      window.location.href = '/login?reset=1';
    } catch { setError('Unable to reach the password reset service.'); } finally { setBusy(false); }
  }

  return <main className="auth-page"><div className="auth-card"><SiteBrand settings={site} className="login-brand" /><div className="panel auth-card-panel"><div className="auth-heading"><p className="eyebrow">Password reset</p><h1>Choose a new password</h1><p>Set a new password for your {site.name} account.</p></div><form onSubmit={submit}><div className="form-group"><label className="form-label" htmlFor="reset-password">New password</label><input id="reset-password" className="form-input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={10} maxLength={128} placeholder="At least 10 characters" required autoFocus /></div><div className="form-group"><label className="form-label" htmlFor="reset-confirm">Confirm new password</label><input id="reset-confirm" className="form-input" type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></div>{error && <p className="auth-error">{error}</p>}<button className={`primary-btn ${busy ? 'button-loading' : ''}`} style={{ width: '100%', justifyContent: 'center' }} disabled={busy || !token}><span className="button-label">Reset password <Icon name="arrow" size={13} /></span>{busy && <Spinner />}</button></form></div></div></main>;
}
