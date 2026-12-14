import { NextResponse } from 'next/server';
import { z } from 'zod';
import { collection } from '@/lib/db';
import { hashPassword, setSession } from '@/lib/auth';

const schema = z.object({ name: z.string().min(2).max(80), email: z.string().email(), password: z.string().min(10).max(128) });

export async function POST(request: Request) {
  try {
    const input = schema.parse(await request.json());
    const email = input.email.toLowerCase().trim();
    const domains = (process.env.ALLOWED_EMAIL_DOMAINS || '').split(',').map((item) => item.trim()).filter(Boolean);
    if (domains.length && !domains.includes(email.split('@')[1])) return NextResponse.json({ error: 'Please use your approved school email address.' }, { status: 400 });
    const users = await collection('users');
    if (await users.findOne({ email })) return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
    const user = { id: crypto.randomUUID(), name: input.name, email, passwordHash: await hashPassword(input.password), role: 'teacher' as const, status: 'active' as const, timezone: 'America/Edmonton', createdAt: new Date(), updatedAt: new Date() };
    await users.insertOne(user);
    await setSession(user);
    return NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof z.ZodError ? 'Please check your details.' : 'Unable to create account.' }, { status: 400 }); }
}
