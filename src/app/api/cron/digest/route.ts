import { NextResponse } from 'next/server';
import { processDigests } from '@/lib/digest';

export async function GET(request: Request) {
  const authorization = request.headers.get('authorization');
  if (!process.env.CRON_SECRET || authorization !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  try { return NextResponse.json(await processDigests()); } catch { return NextResponse.json({ error: 'Digest processing failed.' }, { status: 500 }); }
}
