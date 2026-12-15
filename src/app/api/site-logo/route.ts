import { NextResponse } from 'next/server';
import { getSiteSettings } from '@/lib/site-settings';
import { attachmentBucket, collection } from '@/lib/db';
import { ObjectId } from 'mongodb';
import { Readable } from 'node:stream';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const settings = await getSiteSettings();
    const match = settings.logoUrl.match(/^\/api\/uploads\/([a-f\d]{24})$/i);
    if (!match) return NextResponse.json({ error: 'Site logo is not a stored upload.' }, { status: 404 });
    const attachment = await (await collection<any>('attachments')).findOne({ id: match[1] });
    if (!attachment || !attachment.contentType.startsWith('image/')) return NextResponse.json({ error: 'Site logo not found.' }, { status: 404 });
    const stream = (await attachmentBucket()).openDownloadStream(new ObjectId(match[1]));
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, { headers: { 'Content-Type': attachment.contentType, 'Content-Disposition': 'inline', 'Cache-Control': 'public, max-age=300' } });
  } catch { return NextResponse.json({ error: 'Unable to load site logo.' }, { status: 404 }); }
}
