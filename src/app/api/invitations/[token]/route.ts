import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { hashPassword, setSession } from '@/lib/auth';
import { collection } from '@/lib/db';

const schema = z.object({ name: z.string().trim().min(2).max(80), password: z.string().min(10).max(128) });

export async function POST(request: Request, { params }: { params: { token: string } }) {
  try {
    const input = schema.parse(await request.json());
    const tokenHash = crypto.createHash('sha256').update(params.token).digest('hex');
    const invitations = await collection<any>('staffInvitations');
    const invitation = await invitations.findOne({ tokenHash, usedAt: { $exists: false }, expiresAt: { $gt: new Date() } });
    if (!invitation) return NextResponse.json({ error: 'This invitation is invalid or has expired.' }, { status: 400 });
    const users = await collection<any>('users');
    if (await users.findOne({ email: invitation.email })) return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
    const user = { id: crypto.randomUUID(), name: input.name, email: invitation.email, passwordHash: await hashPassword(input.password), role: 'teacher' as const, status: 'active' as const, timezone: 'America/Edmonton', emailVerifiedAt: new Date(), createdAt: new Date(), updatedAt: new Date() };
    await users.insertOne(user);
    await invitations.updateOne({ id: invitation.id }, { $set: { usedAt: new Date(), acceptedBy: user.id } });
    await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), administratorId: invitation.invitedBy, action: 'staff_invitation_accept', resourceId: user.id, createdAt: new Date() });
    await setSession({ id: user.id, email: user.email, name: user.name, role: user.role, status: user.status });
    return NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Unable to accept this invitation.' }, { status: 400 });
  }
}
