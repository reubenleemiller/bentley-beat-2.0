import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { z } from 'zod';

export async function GET() {
  try {
    const user = await requireUser();
    if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
    const record = await (await collection<any>('users')).findOne({ id: user.id }, { projection: { auditDigestEnabled: 1 } });
    return NextResponse.json({ enabled: Boolean(record?.auditDigestEnabled) });
  } catch { return NextResponse.json({ error: 'Unable to load audit digest settings.' }, { status: 401 }); }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
    const input = z.object({ enabled: z.boolean() }).parse(await request.json());
    await (await collection('users')).updateOne({ id: user.id }, { $set: { auditDigestEnabled: input.enabled, updatedAt: new Date() } });
    await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), administratorId: user.id, action: 'audit_digest_preference_update', newValue: { enabled: input.enabled }, createdAt: new Date() });
    return NextResponse.json({ enabled: input.enabled });
  } catch { return NextResponse.json({ error: 'Unable to update audit digest settings.' }, { status: 400 }); }
}
