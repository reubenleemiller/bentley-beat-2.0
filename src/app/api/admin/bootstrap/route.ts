import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { collection } from '@/lib/db';

const schema = z.object({ email: z.string().email(), token: z.string().min(20) });

export async function POST(request: Request) {
  try {
    const input = schema.parse(await request.json());
    const configured = process.env.ADMIN_BOOTSTRAP_TOKEN;
    if (!configured || configured.length < 20 || !safeEqual(input.token, configured)) return NextResponse.json({ error: 'Bootstrap is not available.' }, { status: 403 });
    const users = await collection<any>('users');
    if (await users.countDocuments({ role: 'admin', status: 'active' })) return NextResponse.json({ error: 'An administrator is already configured.' }, { status: 409 });
    const result = await users.updateOne({ email: input.email.toLowerCase().trim(), status: 'active' }, { $set: { role: 'admin', updatedAt: new Date() } });
    if (!result.matchedCount) return NextResponse.json({ error: 'Verified active user not found.' }, { status: 404 });
    await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), action: 'initial_admin_bootstrap', affectedUserId: input.email.toLowerCase().trim(), createdAt: new Date() });
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ error: 'Unable to bootstrap administrator.' }, { status: 400 }); }
}

function safeEqual(input: string, expected: string) { const a = Buffer.from(input); const b = Buffer.from(expected); return a.length === b.length && crypto.timingSafeEqual(a, b); }
