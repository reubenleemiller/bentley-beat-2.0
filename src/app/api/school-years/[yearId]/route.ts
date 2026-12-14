import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { z } from 'zod';

const schema = z.object({ name: z.string().min(4).max(30).optional(), archived: z.boolean().optional(), order: z.number().optional() });

export async function PATCH(request: Request, context: { params: { yearId: string } }) {
  try { const user = await requireUser(); if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 }); const input = schema.parse(await request.json()); const update = { ...input, updatedAt: new Date(), ...(input.archived === true ? { archivedAt: new Date() } : {}) }; const result = await (await collection<any>('schoolYears')).updateOne({ id: context.params.yearId }, { $set: update }); if (!result.matchedCount) return NextResponse.json({ error: 'School year not found.' }, { status: 404 }); await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), administratorId: user.id, action: input.archived ? 'school_year_archive' : 'school_year_update', resourceId: context.params.yearId, newValue: update, createdAt: new Date() }); return NextResponse.json({ ok: true }); } catch { return NextResponse.json({ error: 'Unable to update school year.' }, { status: 400 }); }
}
