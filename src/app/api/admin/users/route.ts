import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { z } from 'zod';

const schema = z.object({ userId: z.string(), role: z.enum(['teacher', 'admin']).optional(), status: z.enum(['active', 'inactive']).optional() });

export async function GET() { try { const user = await requireUser(); if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 }); return NextResponse.json({ users: await (await collection<any>('users')).find({}, { projection: { passwordHash: 0 } }).sort({ name: 1 }).toArray() }); } catch { return NextResponse.json({ error: 'Unable to load users.' }, { status: 401 }); } }
export async function PATCH(request: Request) { try { const actor = await requireUser(); if (actor.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 }); const input = schema.parse(await request.json()); const update: any = { updatedAt: new Date() }; if (input.role) update.role = input.role; if (input.status) update.status = input.status; await (await collection('users')).updateOne({ id: input.userId }, { $set: update }); await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), administratorId: actor.id, action: 'user_account_update', affectedUserId: input.userId, newValue: update, createdAt: new Date() }); return NextResponse.json({ ok: true }); } catch { return NextResponse.json({ error: 'Unable to update user.' }, { status: 400 }); } }

export async function DELETE(request: Request) {
  try {
    const actor = await requireUser();
    if (actor.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
    const input = z.object({ userId: z.string() }).parse(await request.json());
    if (input.userId === actor.id) return NextResponse.json({ error: 'You cannot delete your own administrator account.' }, { status: 400 });
    const users = await collection<any>('users');
    const target = await users.findOne({ id: input.userId });
    if (!target) return NextResponse.json({ error: 'Staff account not found.' }, { status: 404 });
    if (target.role === 'admin') {
      const adminCount = await users.countDocuments({ role: 'admin', status: 'active' });
      if (adminCount <= 1 && target.status === 'active') return NextResponse.json({ error: 'The last active administrator cannot be deleted.' }, { status: 400 });
    }
    const ownedBoards = await (await collection<any>('boards')).countDocuments({ ownerId: target.id, deletedAt: { $exists: false } });
    if (ownedBoards) return NextResponse.json({ error: 'Transfer or delete this staff member’s boards before deleting the account.' }, { status: 400 });
    const now = new Date();
    await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), administratorId: actor.id, action: 'user_account_delete', affectedUserId: target.id, previousValue: { name: target.name, email: target.email, role: target.role, status: target.status }, createdAt: now });
    await users.deleteOne({ id: target.id });
    await Promise.all([
      (await collection('subscriptions')).deleteMany({ userId: target.id }),
      (await collection('notifications')).deleteMany({ recipientId: target.id }),
      (await collection('bookmarks')).deleteMany({ userId: target.id }),
      (await collection('emailVerifications')).deleteMany({ userId: target.id })
    ]);
    return NextResponse.json({ deleted: true });
  } catch { return NextResponse.json({ error: 'Unable to delete user.' }, { status: 400 }); }
}
