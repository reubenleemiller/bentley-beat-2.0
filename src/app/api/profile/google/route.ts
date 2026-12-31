import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { googleAuthEnabled, verifyGoogleCredential } from '@/lib/google-auth';

const schema = z.object({ credential: z.string().min(1).max(10000) });

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Sign in to manage your Google account.' }, { status: 401 });
  const account = await (await collection<any>('users')).findOne(
    { id: user.id },
    { projection: { googleSub: 1, passwordHash: 1 } },
  );
  return NextResponse.json({
    enabled: googleAuthEnabled(),
    linked: Boolean(account?.googleSub),
    canUnlink: Boolean(account?.passwordHash),
    ...(googleAuthEnabled() ? { clientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID } : {}),
  });
}

export async function POST(request: Request) {
  if (!googleAuthEnabled()) return NextResponse.json({ error: 'Google sign-in is disabled.' }, { status: 404 });
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Sign in to manage your Google account.' }, { status: 401 });
    const input = schema.safeParse(await request.json());
    if (!input.success) return NextResponse.json({ error: 'A valid Google credential is required.' }, { status: 400 });
    const identity = await verifyGoogleCredential(input.data.credential);
    if (!identity) return NextResponse.json({ error: 'Google could not verify this account. Please try again.' }, { status: 401 });
    if (identity.email !== user.email.toLowerCase()) {
      return NextResponse.json({ error: 'Use the Google account with the same email as your school account.' }, { status: 400 });
    }

    const users = await collection<any>('users');
    const linkedAccount = await users.findOne({ googleSub: identity.sub }, { projection: { id: 1 } });
    if (linkedAccount && linkedAccount.id !== user.id) {
      return NextResponse.json({ error: 'This Google account is already linked to another account.' }, { status: 409 });
    }
    const result = await users.updateOne(
      { id: user.id, googleSub: { $in: [null, identity.sub] } },
      { $set: { googleSub: identity.sub, googleLinkedAt: new Date(), updatedAt: new Date() } },
    );
    if (!result.matchedCount) {
      return NextResponse.json({ error: 'A different Google account is already linked.' }, { status: 409 });
    }
    return NextResponse.json({ linked: true });
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: 'A valid Google credential is required.' }, { status: 400 });
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      return NextResponse.json({ error: 'This Google account is already linked to another account.' }, { status: 409 });
    }
    console.error('google_account_link_failed', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Unable to link your Google account right now.' }, { status: 503 });
  }
}

export async function DELETE() {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Sign in to manage your Google account.' }, { status: 401 });
    const users = await collection<any>('users');
    const account = await users.findOne({ id: user.id }, { projection: { googleSub: 1, passwordHash: 1 } });
    if (!account?.googleSub) return NextResponse.json({ linked: false });
    if (!account.passwordHash) {
      return NextResponse.json({
        error: 'Set a password using Forgot password on the sign-in page before unlinking Google.',
      }, { status: 409 });
    }
    await users.updateOne(
      { id: user.id, googleSub: account.googleSub },
      { $unset: { googleSub: '', googleLinkedAt: '' }, $set: { updatedAt: new Date() } },
    );
    return NextResponse.json({ linked: false });
  } catch (error) {
    console.error('google_account_unlink_failed', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Unable to unlink your Google account right now.' }, { status: 503 });
  }
}
