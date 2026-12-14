import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { z } from 'zod';

const schema = z.object({ userId: z.string(), role: z.enum(['teacher', 'admin']).optional(), status: z.enum(['active', 'inactive']).optional() });

export async function GET() { try { const user = await requireUser(); if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 }); return NextResponse.json({ users: await (await collection<any>('users')).find({}, { projection: { passwordHash: 0 } }).sort({ name: 1 }).toArray() }); } catch { return NextResponse.json({ error: 'Unable to load users.' }, { status: 401 }); } }
export async function PATCH(request: Request) { try { const actor = await requireUser(); if (actor.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 }); const input = schema.parse(await request.json()); const update: any = { updatedAt: new Date() }; if (input.role) update.role = input.role; if (input.status) update.status = input.status; await (await collection('users')).updateOne({ id: input.userId }, { $set: update }); await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), administratorId: actor.id, action: 'user_account_update', affectedUserId: input.userId, newValue: update, createdAt: new Date() }); return NextResponse.json({ ok: true }); } catch { return NextResponse.json({ error: 'Unable to update user.' }, { status: 400 }); } }
