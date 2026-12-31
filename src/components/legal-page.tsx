'use client';

import { SiteBrand, useSiteSettings } from './site-settings';
import { useEffect } from 'react';

export function LegalPage({ children }: { children: React.ReactNode }) {
  const site = useSiteSettings();
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('staffroom-screen-ready'));
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="legal-page">
      <header className="legal-page-header">
        <div className="legal-page-bar">
          <a href="/" className="legal-brand-link" aria-label={site.name + ' home'}>
            <SiteBrand settings={site} />
          </a>
          <a href="/login" className="secondary-btn">Sign in</a>
        </div>
      </header>
      <main className="legal-page-content">
        <article className="legal-page-document">
          <p className="eyebrow">Legal information</p>
          {children}
        </article>
      </main>
      <footer className="legal-page-footer">
        <div className="legal-page-bar">
          <SiteBrand settings={site} />
          <nav className="legal-links" aria-label="Legal information">
            <a href="/privacy-policy.html">Privacy policy</a>
            <span aria-hidden="true">·</span>
            <a href="/terms-and-conditions.html">Terms and conditions</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
