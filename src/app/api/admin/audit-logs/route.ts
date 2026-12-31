import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
    const offsetValue = Number(new URL(request.url).searchParams.get('offset') || 0);
    const offset = Number.isSafeInteger(offsetValue) && offsetValue >= 0 ? offsetValue : 0;
    const logsCollection = await collection<any>('auditLogs');
    const [logs, total] = await Promise.all([
      logsCollection.find({}).sort({ createdAt: -1, _id: -1 }).skip(offset).limit(100).toArray(),
      logsCollection.countDocuments({})
    ]);
    const records = logs.map(log => ({ ...log, id: log.id || String(log._id) }));
    return NextResponse.json({ logs: records, total, nextOffset: offset + logs.length < total ? offset + logs.length : null });
  } catch {
    return NextResponse.json({ error: 'Unable to load audit logs.' }, { status: 401 });
  }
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
