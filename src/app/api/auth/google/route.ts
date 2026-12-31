import { NextResponse } from 'next/server';
import { z } from 'zod';
import crypto from 'node:crypto';
import { collection } from '@/lib/db';
import { setSession, verifyPassword } from '@/lib/auth';

const schema = z.object({
  credential: z.string().min(1).max(10000),
  intent: z.enum(['login', 'register']),
  password: z.string().min(1).optional(),
});

type GoogleIdentity = {
  sub: string;
  email: string;
  name?: string;
};

export const dynamic = 'force-dynamic';

function googleAuthEnabled() {
  return process.env.GOOGLE_AUTH_ENABLED === 'true' && Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);
}

async function verifyGoogleCredential(credential: string): Promise<GoogleIdentity | null> {
  const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const payload = await response.json() as Record<string, unknown>;
  const expiresAt = Number(payload.exp);
  if (
    payload.aud !== process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    !['accounts.google.com', 'https://accounts.google.com'].includes(String(payload.iss)) ||
    !payload.sub ||
    !payload.email ||
    !['true', true].includes(payload.email_verified as boolean | string) ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= Math.floor(Date.now() / 1000)
  ) return null;

  return {
    sub: String(payload.sub),
    email: String(payload.email).toLowerCase().trim(),
    name: typeof payload.name === 'string' ? payload.name.trim() : undefined,
  };
}

function domainAllowed(email: string) {
  const domains = (process.env.ALLOWED_EMAIL_DOMAINS || '')
    .split(',')
    .map((item) => item.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
  return !domains.length || domains.includes(email.split('@')[1]);
}

function unavailableUser() {
  return NextResponse.json({ error: 'This account is inactive or still needs email verification.' }, { status: 403 });
}

export async function GET() {
  const enabled = googleAuthEnabled();
  return NextResponse.json({
    enabled,
    ...(enabled ? { clientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID } : {}),
  });
}

export async function POST(request: Request) {
  if (!googleAuthEnabled()) return NextResponse.json({ error: 'Google sign-in is disabled.' }, { status: 404 });

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'A valid Google credential is required.' }, { status: 400 });
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'A valid Google credential is required.' }, { status: 400 });
    const input = parsed.data;
    const identity = await verifyGoogleCredential(input.credential);
    if (!identity) return NextResponse.json({ error: 'Google could not verify this sign-in. Please try again.' }, { status: 401 });

    const users = await collection<any>('users');
    let user = await users.findOne({ googleSub: identity.sub });
    if (!user) {
      user = await users.findOne({ email: identity.email });
      if (user) {
        if (user.googleSub && user.googleSub !== identity.sub) {
          return NextResponse.json({ error: 'This account is already linked to a different Google account.', code: 'GOOGLE_ACCOUNT_MISMATCH' }, { status: 409 });
        }
        if (!input.password) {
          return NextResponse.json({
            error: 'An account already exists with this email. Enter that account’s password to securely link Google.',
            code: 'ACCOUNT_LINK_REQUIRED',
            email: user.email,
          }, { status: 409 });
        }
        if (!user.passwordHash || !(await verifyPassword(input.password, user.passwordHash))) {
          return NextResponse.json({ error: 'That account password is incorrect.' }, { status: 401 });
        }
        if (user.status === 'pending_verification') {
          return NextResponse.json({ error: 'Please verify your email before linking Google.', code: 'EMAIL_NOT_VERIFIED' }, { status: 403 });
        }
        if (user.status !== 'active') return unavailableUser();
        if (user.temporaryPassword && user.temporaryPasswordExpiresAt && new Date(user.temporaryPasswordExpiresAt) <= new Date()) {
          return NextResponse.json({ error: 'This temporary password has expired. Ask an administrator to send a new invitation.' }, { status: 403 });
        }
        const linked = await users.updateOne(
          { id: user.id, googleSub: { $in: [null, identity.sub] } },
          {
            $set: { googleSub: identity.sub, googleLinkedAt: new Date(), updatedAt: new Date() },
            $unset: { temporaryPassword: '', temporaryPasswordExpiresAt: '' },
          },
        );
        if (!linked.matchedCount) {
          const linkedUser = await users.findOne({ googleSub: identity.sub });
          if (!linkedUser || linkedUser.id !== user.id) {
            return NextResponse.json({ error: 'This Google account is already linked to another account.' }, { status: 409 });
          }
        }
      } else {
        if (input.intent === 'login') {
          return NextResponse.json({ error: 'No account exists for this Google email. Choose Sign up with Google to create one.' }, { status: 404 });
        }
        if (!domainAllowed(identity.email)) {
          return NextResponse.json({ error: 'Please use your approved school email address.' }, { status: 400 });
        }
        const name = identity.name || identity.email.split('@')[0];
        const nameParts = name.split(/\s+/);
        const firstName = nameParts.shift() || name;
        user = {
          id: crypto.randomUUID(),
          name,
          firstName,
          lastName: nameParts.join(' '),
          email: identity.email,
          googleSub: identity.sub,
          googleLinkedAt: new Date(),
          emailVerifiedAt: new Date(),
          role: 'teacher',
          status: 'active',
          timezone: 'America/Edmonton',
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        try {
          await users.insertOne(user);
        } catch (error) {
          if ((error as { code?: number }).code !== 11000) throw error;
          if (await users.findOne({ googleSub: identity.sub })) {
            return NextResponse.json({ error: 'This Google account is already linked to another account.' }, { status: 409 });
          }
          const existing = await users.findOne({ email: identity.email });
          if (!existing) throw error;
          return NextResponse.json({
            error: 'An account already exists with this email. Enter that account’s password to securely link Google.',
            code: 'ACCOUNT_LINK_REQUIRED',
            email: existing.email,
          }, { status: 409 });
        }
      }
    }

    if (user.status !== 'active') return unavailableUser();
    await setSession(user);
    return NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    console.error('google_auth_failed', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Google authentication is temporarily unavailable. Please try again.' }, { status: 503 });
  }
}
