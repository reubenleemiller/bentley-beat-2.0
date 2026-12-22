import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionUser, requireUser } from '@/lib/auth';
import { attachmentBucket, collection } from '@/lib/db';
import { ObjectId } from 'mongodb';

const schema = z.object({ firstName: z.string().trim().min(1).max(40), lastName: z.string().trim().min(1).max(60) });

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json({ user });
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const input = schema.parse(await request.json());
    const name = `${input.firstName} ${input.lastName}`;
    await (await collection('users')).updateOne({ id: user.id }, { $set: { ...input, name, updatedAt: new Date() } });
    return NextResponse.json({ user: { ...user, ...input, name } });
  } catch { return NextResponse.json({ error: 'Unable to update your profile.' }, { status: 400 }); }
}

export async function DELETE() {
  try {
    const user = await requireUser();
    const current = await (await collection<any>('users')).findOne({ id: user.id }, { projection: { avatarUrl: 1 } });
    const match = current?.avatarUrl?.match(/^\/api\/uploads\/([a-f\d]{24})$/i);
    await (await collection('users')).updateOne({ id: user.id }, { $unset: { avatarUrl: '' }, $set: { updatedAt: new Date() } });
    if (match) {
      const attachments = await collection<any>('attachments'); const attachment = await attachments.findOne({ id: match[1], profileUserId: user.id });
      if (attachment) { try { await (await attachmentBucket()).delete(new ObjectId(match[1])); } catch { /* Continue when the GridFS object was already absent. */ } await attachments.deleteOne({ id: match[1] }); }
    }
    return NextResponse.json({ removed: true });
  } catch { return NextResponse.json({ error: 'Unable to remove your profile picture.' }, { status: 400 }); }
}
