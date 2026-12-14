import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { collection } from '@/lib/db';

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token');
  const loginUrl = new URL('/login', request.url);
  if (!token) { loginUrl.searchParams.set('error', 'invalid_verification'); return NextResponse.redirect(loginUrl); }
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const verifications = await collection<any>('emailVerifications');
  const record = await verifications.findOne({ tokenHash, usedAt: { $exists: false }, expiresAt: { $gt: new Date() } });
  if (!record) { loginUrl.searchParams.set('error', 'expired_verification'); return NextResponse.redirect(loginUrl); }
  await (await collection('users')).updateOne({ id: record.userId, status: 'pending_verification' }, { $set: { status: 'active', emailVerifiedAt: new Date(), updatedAt: new Date() } });
  await verifications.updateOne({ id: record.id }, { $set: { usedAt: new Date() } });
  loginUrl.searchParams.set('verified', '1'); return NextResponse.redirect(loginUrl);
}
