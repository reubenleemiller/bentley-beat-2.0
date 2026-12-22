import { getSiteSettings } from '@/lib/site-settings';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  let logo = '';
  try {
    const settings = await getSiteSettings();
    logo = settings.logoUrl.startsWith('/api/uploads/') ? '/api/site-logo' : settings.logoUrl;
  } catch { /* The white fallback still makes a usable favicon when the DB is unavailable. */ }
  // Chrome is unreliable with redirected favicons (especially across domains).
  // Proxy the original image bytes so the icon response is always a direct image.
  if (logo) {
    try {
      const source = await fetch(new URL(logo, request.url), { cache: 'no-store' });
      const contentType = source.headers.get('content-type');
      if (source.ok && contentType?.startsWith('image/')) return new Response(await source.arrayBuffer(), { headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=300' } });
    } catch { /* Render the built-in white fallback below. */ }
  }
  return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="white"/><path d="M16 18h32v22H31l-9 8v-8h-6z" fill="#238985"/></svg>', { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=300' } });
}
