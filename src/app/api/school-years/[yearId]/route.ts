import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { z } from 'zod';

const schema = z.object({ name: z.string().min(4).max(30).optional(), archived: z.boolean().optional(), order: z.number().optional() });

export async function PATCH(request: Request, context: { params: { yearId: string } }) {
  try { const user = await requireUser(); if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 }); const input = schema.parse(await request.json()); const update = { ...input, updatedAt: new Date(), ...(input.archived === true ? { archivedAt: new Date() } : {}) }; const result = await (await collection<any>('schoolYears')).updateOne({ id: context.params.yearId }, { $set: update }); if (!result.matchedCount) return NextResponse.json({ error: 'School year not found.' }, { status: 404 }); await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), administratorId: user.id, action: input.archived ? 'school_year_archive' : 'school_year_update', resourceId: context.params.yearId, newValue: update, createdAt: new Date() }); return NextResponse.json({ ok: true }); } catch { return NextResponse.json({ error: 'Unable to update school year.' }, { status: 400 }); }
}

export async function DELETE(_: Request, context: { params: { yearId: string } }) {
  try {
    const user = await requireUser();
    if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
    const schoolYears = await collection<any>('schoolYears');
    const year = await schoolYears.findOne({ id: context.params.yearId });
    if (!year) return NextResponse.json({ error: 'School year not found.' }, { status: 404 });
    const boardCount = await (await collection<any>('boards')).countDocuments({ schoolYearId: year.id, deletedAt: { $exists: false } });
    if (boardCount > 0) return NextResponse.json({ error: 'Move or delete the boards in this school year before deleting it.' }, { status: 409 });
    await schoolYears.deleteOne({ id: year.id });
    await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), administratorId: user.id, action: 'school_year_delete', resourceId: year.id, previousValue: year, createdAt: new Date() });
    return NextResponse.json({ deleted: true });
  } catch { return NextResponse.json({ error: 'Unable to delete school year.' }, { status: 400 }); }
}
