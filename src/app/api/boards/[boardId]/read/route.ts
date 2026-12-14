import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';

export async function POST(_: Request, context: { params: { boardId: string } }) {
  try { const user = await requireUser(); const subscriptions = await collection<any>('subscriptions'); await subscriptions.updateOne({ userId: user.id, boardId: context.params.boardId }, { $set: { lastVisitedAt: new Date(), lastReadAt: new Date() }, $setOnInsert: { id: crypto.randomUUID(), notificationFrequency: 'none', createdAt: new Date() } }, { upsert: true }); return NextResponse.json({ ok: true }); } catch { return NextResponse.json({ error: 'Unable to mark board read.' }, { status: 400 }); }
}
