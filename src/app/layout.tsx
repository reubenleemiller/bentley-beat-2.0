import type { Metadata } from 'next';
import './globals.css';
import 'katex/dist/katex.min.css';
import { getSiteSettings } from '@/lib/site-settings';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  let name = process.env.NEXT_PUBLIC_SITE_NAME || 'Staffroom';
  try { name = (await getSiteSettings()).name; } catch { /* Use the environment fallback when the database is unavailable. */ }
  return { title: `${name} | School communication, made simple`, description: 'A calm, focused home for school staff communication.', icons: { icon: '/api/favicon?v=3' } };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
