import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { envSiteSettings, getSiteSettings } from '@/lib/site-settings';
import { sanitizeHtml } from '@/lib/sanitize';
import { z } from 'zod';

const color = z.string().regex(/^#[0-9a-f]{6}$/i, 'Colors must be six-digit hex values.');
const schema = z.object({ name: z.string().trim().min(2).max(80), logoUrl: z.string().trim().max(500).refine((value) => !value || /^(https?:\/\/|\/)/i.test(value), 'Logo URL must be a web or site-relative URL.'), bannerHtml: z.string().max(10000), theme: z.enum(['mint', 'ocean', 'sunset', 'lavender', 'custom']), colors: z.object({ ink: color, muted: color, paper: color, surface: color, navy: color, teal: color, coral: color, gold: color }) });

export async function GET() {
  try { const user = await requireUser(); if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 }); return NextResponse.json({ settings: await getSiteSettings() }); }
  catch { return NextResponse.json({ error: 'Unable to load site settings.' }, { status: 401 }); }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser(); if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
    const input = schema.parse(await request.json()); const settings = { name: input.name, logoUrl: input.logoUrl, bannerHtml: sanitizeHtml(input.bannerHtml), theme: input.theme, colors: input.colors, updatedAt: new Date(), updatedBy: user.id };
    await (await collection('siteSettings')).updateOne({ id: 'global' }, { $set: settings, $setOnInsert: { id: 'global', createdAt: new Date() } }, { upsert: true });
    await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), administratorId: user.id, action: 'site_settings_update', newValue: { name: settings.name, logoUrl: settings.logoUrl, bannerHtml: settings.bannerHtml, theme: settings.theme, colors: settings.colors }, createdAt: new Date() });
    return NextResponse.json({ settings: { ...envSiteSettings(), ...settings } });
  } catch { return NextResponse.json({ error: 'Unable to update site settings.' }, { status: 400 }); }
}
