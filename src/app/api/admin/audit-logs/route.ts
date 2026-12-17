import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';

export async function GET() {
  try { const user = await requireUser(); if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 }); const logs = await (await collection<any>('auditLogs')).find({}).sort({ createdAt: -1 }).limit(100).toArray(); return NextResponse.json({ logs }); } catch { return NextResponse.json({ error: 'Unable to load audit logs.' }, { status: 401 }); }
}

export async function DELETE() {
  try {
    const user = await requireUser();
    if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
    await Promise.all([(await collection('auditLogs')).deleteMany({}), (await collection('auditDigestDeliveries')).deleteMany({})]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Unable to clear audit events.' }, { status: 500 });
  }
}
