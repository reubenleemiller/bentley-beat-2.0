import { collection } from './db';
import { sanitizeHtml } from './sanitize';

export type SiteSettingsRecord = { name: string; logoUrl: string; bannerHtml: string; theme: 'mint' | 'ocean' | 'sunset' | 'lavender' | 'custom'; colors: { ink: string; muted: string; paper: string; surface: string; navy: string; teal: string; coral: string; gold: string }; updatedAt?: Date };

export const envSiteSettings = (): SiteSettingsRecord => ({
  name: process.env.NEXT_PUBLIC_SITE_NAME || 'Staffroom',
  logoUrl: process.env.NEXT_PUBLIC_SITE_LOGO_URL || '',
  bannerHtml: process.env.NEXT_PUBLIC_SITE_BANNER_HTML ? sanitizeHtml(process.env.NEXT_PUBLIC_SITE_BANNER_HTML) : '',
  theme: ['mint', 'ocean', 'sunset', 'lavender', 'custom'].includes(process.env.NEXT_PUBLIC_SITE_THEME || '') ? process.env.NEXT_PUBLIC_SITE_THEME as SiteSettingsRecord['theme'] : 'mint',
  colors: { ink: '#19252c', muted: '#718087', paper: '#fbfcfa', surface: '#ffffff', navy: '#18353d', teal: '#238985', coral: '#e77c61', gold: '#f3b665' }
});

export async function getSiteSettings() {
  const defaults = envSiteSettings();
  const saved = await (await collection<any>('siteSettings')).findOne({ id: 'global' });
  return { ...defaults, ...(saved ? { name: saved.name, logoUrl: saved.logoUrl, bannerHtml: saved.bannerHtml, theme: saved.theme || defaults.theme, colors: { ...defaults.colors, ...(saved.colors || {}) }, updatedAt: saved.updatedAt } : {}) };
}
