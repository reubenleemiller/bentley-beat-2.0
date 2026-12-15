import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { collection } from '@/lib/db';
import { sendPasswordResetEmail } from '@/lib/email';

const schema = z.object({ email: z.string().email() });

export async function POST(request: Request) {
  try {
    const { email: rawEmail } = schema.parse(await request.json());
    const email = rawEmail.toLowerCase().trim();
    const user = await (await collection<any>('users')).findOne({ email, status: { $ne: 'inactive' } });
    if (user) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const resets = await collection<any>('passwordResets');
      await resets.updateMany({ userId: user.id, usedAt: { $exists: false } }, { $set: { usedAt: new Date() } });
      const resetId = crypto.randomUUID();
      await resets.insertOne({ id: resetId, userId: user.id, tokenHash: crypto.createHash('sha256').update(rawToken).digest('hex'), expiresAt: new Date(Date.now() + 60 * 60 * 1000), createdAt: new Date() });
      try {
        await sendPasswordResetEmail(user.email, user.name, rawToken);
      } catch (error) {
        await resets.updateOne({ id: resetId }, { $set: { usedAt: new Date(), deliveryFailedAt: new Date() } });
        console.error('password_reset_email_failed', { message: error instanceof Error ? error.message : 'unknown error', emailDomain: email.split('@')[1] || 'unknown' });
        return NextResponse.json({ error: 'The reset email could not be sent. Check the Resend API key, sender address, and verified sending domain.' }, { status: 503 });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('password_reset_request_failed', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Unable to request a password reset right now.' }, { status: 503 });
  }
}
