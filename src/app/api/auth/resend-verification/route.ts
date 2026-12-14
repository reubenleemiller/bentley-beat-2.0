import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { collection } from '@/lib/db';
import { sendVerificationEmail } from '@/lib/email';

const schema = z.object({ email: z.string().email() });

export async function POST(request: Request) {
  try {
    const { email } = schema.parse(await request.json());
    const users = await collection<any>('users'); const user = await users.findOne({ email: email.toLowerCase().trim(), status: 'pending_verification' });
    if (user) {
      const rawToken = crypto.randomBytes(32).toString('hex'); const verifications = await collection('emailVerifications');
      await verifications.updateMany({ userId: user.id, usedAt: { $exists: false } }, { $set: { usedAt: new Date() } });
      await verifications.insertOne({ id: crypto.randomUUID(), userId: user.id, tokenHash: crypto.createHash('sha256').update(rawToken).digest('hex'), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), createdAt: new Date() });
      await sendVerificationEmail(user.email, user.name, rawToken);
    }
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ ok: true }); }
}
