import { NextResponse } from 'next/server';
import { getSiteSettings, envSiteSettings } from '@/lib/site-settings';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try { return NextResponse.json({ settings: await getSiteSettings() }); }
  catch { return NextResponse.json({ settings: envSiteSettings() }); }
}
