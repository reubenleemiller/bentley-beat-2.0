import { NextResponse } from 'next/server';
import { z } from 'zod';
import { collection } from '@/lib/db';
import { hashPassword } from '@/lib/auth';
import { sendVerificationEmail } from '@/lib/email';
import crypto from 'node:crypto';

const schema = z.object({ name: z.string().min(2).max(80), email: z.string().email(), password: z.string().min(10).max(128) });

export async function POST(request: Request) {
  let stage = 'request';
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Please check your details. The request body was not valid JSON.', code: 'INVALID_INPUT' }, { status: 400 });
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Please check your details. Name must be at least 2 characters, email must be valid, and password must be at least 10 characters.', code: 'INVALID_INPUT' }, { status: 400 });
    const input = parsed.data;
    const email = input.email.toLowerCase().trim();
    const domains = (process.env.ALLOWED_EMAIL_DOMAINS || '').split(',').map((item) => item.trim().toLowerCase().replace(/^@/, '')).filter(Boolean);
    if (domains.length && !domains.includes(email.split('@')[1])) return NextResponse.json({ error: 'Please use your approved school email address.', code: 'INVALID_EMAIL_DOMAIN' }, { status: 400 });
    stage = 'database';
    const users = await collection('users');
    if (await users.findOne({ email })) return NextResponse.json({ error: 'An account with this email already exists.', code: 'ACCOUNT_EXISTS' }, { status: 409 });
    const nameParts = input.name.trim().split(/\s+/); const firstName = nameParts.shift() || ''; const lastName = nameParts.join(' ');
    const user = { id: crypto.randomUUID(), name: input.name, firstName, lastName, email, passwordHash: await hashPassword(input.password), role: 'teacher' as const, status: 'pending_verification' as const, timezone: 'America/Edmonton', createdAt: new Date(), updatedAt: new Date() };
    let userInserted = false;
    const rawToken = crypto.randomBytes(32).toString('hex');
    try {
      await users.insertOne(user);
      userInserted = true;
      await (await collection('emailVerifications')).insertOne({ id: crypto.randomUUID(), userId: user.id, tokenHash: crypto.createHash('sha256').update(rawToken).digest('hex'), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), createdAt: new Date() });
    } catch (error) {
      if (userInserted) await users.deleteOne({ id: user.id }).catch(() => undefined);
      throw error;
    }
    stage = 'email';
    try { await sendVerificationEmail(user.email, user.name, rawToken); } catch (error) { console.error('registration_verification_email_failed', error instanceof Error ? error.message : 'unknown error'); await users.deleteOne({ id: user.id }); await (await collection('emailVerifications')).deleteMany({ userId: user.id }); return NextResponse.json({ error: 'We could not send the verification email. Check your email configuration and try again.', code: 'EMAIL_DELIVERY_FAILED' }, { status: 503 }); }
    return NextResponse.json({ verificationRequired: true, email: user.email }, { status: 201 });
  } catch (error) { console.error('registration_failed', { stage, message: error instanceof Error ? error.message : 'unknown error' }); if (stage === 'database') return NextResponse.json({ error: 'The registration database is temporarily unavailable. Please try again.', code: 'DATABASE_UNAVAILABLE' }, { status: 503 }); return NextResponse.json({ error: 'Registration service is temporarily unavailable. Please try again.', code: 'REGISTRATION_SERVICE_UNAVAILABLE' }, { status: 503 }); }
}
