import { NextResponse } from 'next/server';
import { z } from 'zod';
import { collection } from '@/lib/db';
import { hashPassword } from '@/lib/auth';
import { sendVerificationEmail } from '@/lib/email';
import crypto from 'node:crypto';

const schema = z.object({ name: z.string().min(2).max(80), email: z.string().email(), password: z.string().min(10).max(128) });

export async function POST(request: Request) {
  try {
    const input = schema.parse(await request.json());
    const email = input.email.toLowerCase().trim();
    const domains = (process.env.ALLOWED_EMAIL_DOMAINS || '').split(',').map((item) => item.trim()).filter(Boolean);
    if (domains.length && !domains.includes(email.split('@')[1])) return NextResponse.json({ error: 'Please use your approved school email address.' }, { status: 400 });
    const users = await collection('users');
    if (await users.findOne({ email })) return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
    const user = { id: crypto.randomUUID(), name: input.name, email, passwordHash: await hashPassword(input.password), role: 'teacher' as const, status: 'pending_verification' as const, timezone: 'America/Edmonton', createdAt: new Date(), updatedAt: new Date() };
    await users.insertOne(user);
    const rawToken = crypto.randomBytes(32).toString('hex');
    await (await collection('emailVerifications')).insertOne({ id: crypto.randomUUID(), userId: user.id, tokenHash: crypto.createHash('sha256').update(rawToken).digest('hex'), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), createdAt: new Date() });
    try { await sendVerificationEmail(user.email, user.name, rawToken); } catch (error) { console.error('registration_verification_email_failed', error instanceof Error ? error.message : 'unknown error'); await users.deleteOne({ id: user.id }); await (await collection('emailVerifications')).deleteMany({ userId: user.id }); return NextResponse.json({ error: 'We could not send the verification email. Check your email configuration and try again.' }, { status: 503 }); }
    return NextResponse.json({ verificationRequired: true, email: user.email }, { status: 201 });
  } catch (error) { console.error('registration_failed', error instanceof Error ? error.message : 'unknown error'); return NextResponse.json({ error: error instanceof z.ZodError ? 'Please check your details.' : 'Unable to create account.' }, { status: 400 }); }
}
