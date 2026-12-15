import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { sendInviteEmail } from '@/lib/email';

const schema = z.object({ emails: z.array(z.string().email()).min(1).max(100) });

export async function POST(request: Request) {
  try {
    const actor = await requireUser();
    if (actor.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
    const input = schema.parse(await request.json());
    const emails = [...new Set(input.emails.map((email) => email.trim().toLowerCase()))];
    const users = await collection<any>('users');
    const invitations = await collection<any>('staffInvitations');
    const invited: string[] = [];
    const skipped: string[] = [];
    const failed: string[] = [];
    for (const email of emails) {
      if (await users.findOne({ email })) { skipped.push(email); continue; }
      const rawToken = crypto.randomBytes(32).toString('hex');
      await invitations.deleteMany({ email });
      await invitations.insertOne({ id: crypto.randomUUID(), email, tokenHash: crypto.createHash('sha256').update(rawToken).digest('hex'), invitedBy: actor.id, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), createdAt: new Date() });
      try {
        await sendInviteEmail(email, rawToken);
        invited.push(email);
      } catch (error) {
        console.error('staff_invitation_email_failed', error instanceof Error ? error.message : 'unknown error');
        await invitations.deleteOne({ email });
        failed.push(email);
      }
    }
    await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), administratorId: actor.id, action: 'staff_invitation_send', newValue: { invited, skipped, failed }, createdAt: new Date() });
    return NextResponse.json({ invited, skipped, failed });
  } catch {
    return NextResponse.json({ error: 'Unable to send staff invitations.' }, { status: 400 });
  }
}
