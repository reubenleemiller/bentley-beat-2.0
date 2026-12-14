import { NextResponse } from 'next/server';
import { z } from 'zod';
import { collection } from '@/lib/db';
import { setSession, verifyPassword } from '@/lib/auth';

const schema = z.object({ email: z.string().email(), password: z.string().min(1) });

export async function POST(request: Request) {
  try {
    const input = schema.parse(await request.json());
    const user = await (await collection('users')).findOne<any>({ email: input.email.toLowerCase().trim() });
    if (!user || user.status !== 'active' || !(await verifyPassword(input.password, user.passwordHash))) return NextResponse.json({ error: 'Email or password is incorrect.' }, { status: 401 });
    await setSession(user);
    return NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch { return NextResponse.json({ error: 'Unable to sign in.' }, { status: 400 }); }
}
