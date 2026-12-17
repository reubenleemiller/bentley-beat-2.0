'use client';

import { useEffect, useState } from 'react';
import { SiteBrand, useSiteSettings } from '@/components/site-settings';
import { Icon, Spinner } from '@/components/icons';

export default function InvitePage({ params }: { params: { token: string } }) {
  const site = useSiteSettings();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [temporaryAdmin, setTemporaryAdmin] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { void fetch(`/api/invitations/${encodeURIComponent(params.token)}`).then(async (response) => response.ok ? response.json() : null).then((data) => setTemporaryAdmin(Boolean(data?.temporaryAccount && data?.role === 'admin'))).catch(() => undefined); }, [params.token]);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!temporaryAdmin && password !== confirmation) { setError('Passwords do not match.'); return; }
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/invitations/${encodeURIComponent(params.token)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(temporaryAdmin ? {} : { name, password }) });
      const data = await response.json();
      if (!response.ok) { setError(data.error || 'Unable to accept invitation.'); return; }
      window.location.href = '/';
    } catch { setError('Unable to reach the invitation service.'); } finally { setBusy(false); }
  }
  return <main className="auth-page"><div className="auth-card"><SiteBrand settings={site} className="login-brand" /><div className="panel" style={{ padding: 25 }}><div className="auth-heading"><p className="eyebrow">{temporaryAdmin ? 'Administrator invitation' : 'Staff invitation'}</p><h1>{temporaryAdmin ? 'Secure administrator sign-in' : `Join ${site.name}`}</h1><p>{temporaryAdmin ? 'Use this one-time link to sign in. You can also use the temporary password in your invitation email.' : 'Set your details to activate your teacher dashboard.'}</p></div><form onSubmit={submit}>{!temporaryAdmin && <><div className="form-group"><label className="form-label" htmlFor="invite-name">Full name</label><input id="invite-name" className="form-input" value={name} onChange={(event) => setName(event.target.value)} required autoFocus /></div><div className="form-group"><label className="form-label" htmlFor="invite-password">Password</label><input id="invite-password" className="form-input" type="password" minLength={10} value={password} onChange={(event) => setPassword(event.target.value)} required /></div><div className="form-group"><label className="form-label" htmlFor="invite-confirm">Confirm password</label><input id="invite-confirm" className="form-input" type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></div></>}{error && <p className="auth-error">{error}</p>}<button className={`primary-btn ${busy ? 'button-loading' : ''}`} style={{ width: '100%', justifyContent: 'center' }} disabled={busy}><span className="button-label">{temporaryAdmin ? 'Sign in securely' : 'Create account'} <Icon name="arrow" size={13} /></span>{busy && <Spinner />}</button></form></div></div></main>;
}
