import type { Metadata, Viewport } from 'next';
import './globals.css';
import '@fortawesome/fontawesome-svg-core/styles.css';
import 'katex/dist/katex.min.css';
import { getSiteSettings } from '@/lib/site-settings';
import { StartupLoader } from '@/components/startup-loader';
import { ClientBootstrap } from '@/components/client-bootstrap';
import { AdditionalLegalFooter } from '@/components/legal-links';

export const dynamic = 'force-dynamic';
export const viewport: Viewport = {
  themeColor: '#18353d',
  viewportFit: 'cover',
};

export async function generateMetadata(): Promise<Metadata> {
  let name = process.env.NEXT_PUBLIC_SITE_NAME || 'Staffroom';
  let logoUrl = process.env.NEXT_PUBLIC_SITE_LOGO_URL || '';
  let logoVersion = '0';
  try {
    const settings = await getSiteSettings();
    name = settings.name;
    logoUrl = settings.logoUrl;
    logoVersion = settings.updatedAt ? new Date(settings.updatedAt).getTime().toString() : logoVersion;
  } catch { /* Use the environment fallback when the database is unavailable. */ }
  const appIcon = logoUrl ? `/api/site-logo?icon=1&v=${encodeURIComponent(logoVersion)}` : '';
  return {
    title: `${name} | School communication, made simple`,
    description: 'A calm, focused home for school staff communication.',
    applicationName: name,
    manifest: '/manifest.webmanifest',
    appleWebApp: { capable: true, statusBarStyle: 'default', title: name },
    icons: appIcon
      ? { icon: [{ url: appIcon }], apple: [{ url: appIcon }] }
      : {
          icon: ['/api/favicon?v=3', { url: '/icons/staffroom-192.png', sizes: '192x192', type: 'image/png' }],
          apple: [{ url: '/icons/staffroom-180.png', sizes: '180x180', type: 'image/png' }],
        },
    other: { 'mobile-web-app-capable': 'yes' },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <StartupLoader />
        <ClientBootstrap />
        {children}
        <AdditionalLegalFooter />
      </body>
    </html>
  );
}
