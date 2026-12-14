import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { z } from 'zod';

const schema = z.object({ notificationFrequency: z.enum(['immediate', 'daily', 'none']).optional() });

export async function PUT(request: Request, context: { params: { boardId: string } }) {
  try {
    const user = await requireUser();
    const input = schema.parse(await request.json().catch(() => ({})));
    const subscriptions = await collection<any>('subscriptions');
    const existing = await subscriptions.findOne({ userId: user.id, boardId: context.params.boardId });
    if (existing) await subscriptions.updateOne({ id: existing.id }, { $set: { notificationFrequency: input.notificationFrequency || existing.notificationFrequency, updatedAt: new Date() } });
    else await subscriptions.insertOne({ id: crypto.randomUUID(), userId: user.id, boardId: context.params.boardId, notificationFrequency: input.notificationFrequency || 'immediate', createdAt: new Date(), lastVisitedAt: null });
    return NextResponse.json({ subscribed: true, notificationFrequency: input.notificationFrequency || existing?.notificationFrequency || 'immediate' });
  } catch { return NextResponse.json({ error: 'Unable to update subscription.' }, { status: 400 }); }
}

export async function DELETE(_: Request, context: { params: { boardId: string } }) {
  try { const user = await requireUser(); await (await collection<any>('subscriptions')).deleteOne({ userId: user.id, boardId: context.params.boardId }); return NextResponse.json({ subscribed: false }); } catch { return NextResponse.json({ error: 'Unable to unsubscribe.' }, { status: 400 }); }
}
