import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { z } from 'zod';

const schema = z.object({ name: z.string().min(4).max(30), startDate: z.coerce.date(), endDate: z.coerce.date() });

export async function GET() { try { await requireUser(); return NextResponse.json({ schoolYears: await (await collection<any>('schoolYears')).find({}).sort({ order: 1, startDate: -1 }).toArray() }); } catch { return NextResponse.json({ error: 'Unable to load school years.' }, { status: 401 }); } }
export async function POST(request: Request) { try { const user = await requireUser(); if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 }); const input = schema.parse(await request.json()); const schoolYear = { id: crypto.randomUUID(), ...input, archived: false, order: Date.now(), createdAt: new Date(), updatedAt: new Date() }; await (await collection('schoolYears')).insertOne(schoolYear); return NextResponse.json({ schoolYear }, { status: 201 }); } catch { return NextResponse.json({ error: 'Unable to create school year.' }, { status: 400 }); } }
