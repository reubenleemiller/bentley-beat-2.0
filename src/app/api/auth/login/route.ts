import { NextResponse } from 'next/server';
import { z } from 'zod';
import { collection } from '@/lib/db';
import { setSession, verifyPassword } from '@/lib/auth';

const schema = z.object({ email: z.string().email(), password: z.string().min(1) });

export async function POST(request: Request) {
  try {
    const input = schema.parse(await request.json());
    const user = await (await collection('users')).findOne<any>({ email: input.email.toLowerCase().trim() });
    if (!user || !user.passwordHash || !(await verifyPassword(input.password, user.passwordHash))) return NextResponse.json({ error: 'Email or password is incorrect.' }, { status: 401 });
    if (user.temporaryPassword && user.temporaryPasswordExpiresAt && new Date(user.temporaryPasswordExpiresAt) <= new Date()) return NextResponse.json({ error: 'This temporary password has expired. Ask an administrator to send a new invitation.' }, { status: 403 });
    if (user.status === 'pending_verification') return NextResponse.json({ error: 'Please verify your email before signing in.', code: 'EMAIL_NOT_VERIFIED' }, { status: 403 });
    if (user.status !== 'active') return NextResponse.json({ error: 'This account is inactive.' }, { status: 403 });
    if (user.temporaryPassword) await (await collection('users')).updateOne({ id: user.id }, { $unset: { temporaryPassword: '', temporaryPasswordExpiresAt: '' }, $set: { updatedAt: new Date() } });
    await setSession(user);
    return NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch { return NextResponse.json({ error: 'Unable to sign in.' }, { status: 400 }); }
}
