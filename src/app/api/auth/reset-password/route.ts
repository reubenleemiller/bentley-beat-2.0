import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { collection } from '@/lib/db';
import { hashPassword } from '@/lib/auth';

const schema = z.object({ token: z.string().min(32), password: z.string().min(10).max(128) });

export async function POST(request: Request) {
  try {
    const input = schema.parse(await request.json());
    const tokenHash = crypto.createHash('sha256').update(input.token).digest('hex');
    const resets = await collection<any>('passwordResets');
    const reset = await resets.findOne({ tokenHash, usedAt: { $exists: false }, expiresAt: { $gt: new Date() } });
    if (!reset) return NextResponse.json({ error: 'This password reset link is invalid or has expired.' }, { status: 400 });
    const result = await (await collection<any>('users')).updateOne({ id: reset.userId }, { $set: { passwordHash: await hashPassword(input.password), updatedAt: new Date(), passwordChangedAt: new Date() } });
    if (!result.matchedCount) return NextResponse.json({ error: 'This password reset link is invalid or has expired.' }, { status: 400 });
    await resets.updateOne({ id: reset.id }, { $set: { usedAt: new Date() } });
    await resets.updateMany({ userId: reset.userId, usedAt: { $exists: false } }, { $set: { usedAt: new Date() } });
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ error: 'Unable to reset your password. Please request a new link.' }, { status: 400 }); }
}
