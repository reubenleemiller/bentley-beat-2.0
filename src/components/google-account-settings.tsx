'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Spinner } from '@/components/icons';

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

type AccountStatus = { enabled: boolean; linked: boolean; canUnlink: boolean; clientId?: string };

export function GoogleAccountSettings() {
  const buttonRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<AccountStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    const response = await fetch('/api/profile/google');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Unable to load Google account settings.');
    setStatus(data);
  }, []);

  useEffect(() => {
    void refresh().catch((caught) => setError(caught instanceof Error ? caught.message : 'Unable to load Google account settings.'));
  }, [refresh]);

  const link = useCallback(async (credential: string) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/profile/google', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to link your Google account.');
      await refresh();
      setMessage('Google account linked.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to link your Google account.');
    } finally {
      setBusy(false);
    }
  }, [refresh]);

  useEffect(() => {
    if (!status?.enabled || !status.clientId || status.linked || !buttonRef.current) return;
    const clientId = status.clientId;
    const renderButton = () => {
      if (!window.google?.accounts || !buttonRef.current) return;
      buttonRef.current.replaceChildren();
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => void link(response.credential),
      });
      window.google.accounts.id.renderButton(buttonRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'signin_with',
        shape: 'rectangular',
        width: Math.min(buttonRef.current.clientWidth, 370),
      });
    };
    let script = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
    if (window.google?.accounts) renderButton();
    else if (script) script.addEventListener('load', renderButton);
    else {
      script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.googleIdentity = 'true';
      script.addEventListener('load', renderButton);
      document.head.appendChild(script);
    }
    return () => script?.removeEventListener('load', renderButton);
  }, [link, status]);

  async function unlink() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/profile/google', { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to unlink your Google account.');
      await refresh();
      setMessage('Google account unlinked.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to unlink your Google account.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="google-account-settings">
      <div>
        <h3>Google account</h3>
        <p>{!status ? 'Checking account status…' : status.linked ? 'Linked to your school account.' : 'Not linked to your school account.'}</p>
      </div>
      {status?.linked
        ? <button type="button" className="secondary-btn danger-action" disabled={busy || !status.canUnlink} onClick={() => void unlink()}>{busy ? 'Unlinking…' : 'Unlink Google account'}</button>
        : status?.enabled && <div className={busy ? 'google-account-button is-busy' : 'google-account-button'} ref={buttonRef} />}
      {status?.linked && !status.canUnlink && <p className="google-account-help">Set a password using Forgot password on the sign-in page before unlinking Google.</p>}
      {status && !status.enabled && <p className="google-account-help">Google sign-in is not available right now.</p>}
      {busy && <Spinner />}
      {error && <p className="auth-error">{error}</p>}
      {message && <p className="auth-notice">{message}</p>}
    </section>
  );
}
