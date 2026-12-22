'use client';

import { useEffect, useLayoutEffect, useState } from 'react';
import { Icon } from './icons';

export type SiteTheme = 'mint' | 'ocean' | 'sunset' | 'lavender' | 'custom';
export type SiteColors = { ink: string; muted: string; paper: string; surface: string; navy: string; teal: string; coral: string; gold: string };
export type SiteSettings = { name: string; logoUrl: string; bannerHtml: string; theme: SiteTheme; colors: SiteColors };

export const defaultSiteSettings: SiteSettings = {
  name: process.env.NEXT_PUBLIC_SITE_NAME || 'Staffroom',
  logoUrl: process.env.NEXT_PUBLIC_SITE_LOGO_URL || '',
  bannerHtml: process.env.NEXT_PUBLIC_SITE_BANNER_HTML || '',
  theme: (process.env.NEXT_PUBLIC_SITE_THEME as SiteTheme) || 'mint',
  colors: { ink: '#19252c', muted: '#718087', paper: '#fbfcfa', surface: '#ffffff', navy: '#18353d', teal: '#238985', coral: '#e77c61', gold: '#f3b665' }
};

export function applySiteSettings(settings: SiteSettings) {
  document.documentElement.dataset.theme = settings.theme;
  document.title = settings.name;
  Object.keys(defaultSiteSettings.colors).forEach((name) => document.documentElement.style.removeProperty(`--${name}`));
  if (settings.theme === 'custom') Object.entries(settings.colors).forEach(([name, value]) => document.documentElement.style.setProperty(`--${name}`, value));
}

export function useSiteSettings(initialSettings: SiteSettings = defaultSiteSettings, loadRemote = true) {
  const [settings, setSettings] = useState<SiteSettings>(initialSettings);
  useLayoutEffect(() => { applySiteSettings(settings); }, [settings]);
  useEffect(() => {
    if (!loadRemote) return;
    void fetch('/api/site-settings', { cache: 'no-store' }).then((response) => response.ok ? response.json() : null).then((data) => { if (data?.settings) setSettings({ ...defaultSiteSettings, ...data.settings, colors: { ...defaultSiteSettings.colors, ...(data.settings.colors || {}) } }); }).catch(() => undefined);
  }, [loadRemote]);
  return settings;
}

export function SiteBrand({ settings, className = '' }: { settings: SiteSettings; className?: string }) {
  const logoSrc = settings.logoUrl.startsWith('/api/uploads/') ? '/api/site-logo' : settings.logoUrl;
  return <div className={`brand ${className}`}><span className={`brand-mark ${settings.logoUrl ? 'brand-mark-custom' : ''}`}>{settings.logoUrl ? <img src={logoSrc} alt="" /> : <Icon name="message" size={18} stroke={2.1} />}</span><span><span className="brand-name">{settings.name}</span><span className="brand-sub">Staff communication</span></span></div>;
}
