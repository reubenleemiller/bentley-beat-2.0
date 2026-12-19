import { NextResponse } from 'next/server';
import { ImageResponse } from 'next/og';
import React from 'react';
import { getSiteSettings } from '@/lib/site-settings';
import { attachmentBucket, collection } from '@/lib/db';
import { ObjectId } from 'mongodb';
import { Readable } from 'node:stream';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const settings = await getSiteSettings();
    const match = settings.logoUrl.match(/^\/api\/uploads\/([a-f\d]{24})$/i);
    const icon = new URL(request.url).searchParams.get('icon') === '1';
    if (icon && settings.logoUrl) {
      let contentType = '';
      let bytes: Buffer;
      if (match) {
        const attachment = await (await collection<any>('attachments')).findOne({ id: match[1] });
        if (!attachment || !attachment.contentType.startsWith('image/'))
          return NextResponse.json({ error: 'Site logo not found.' }, { status: 404 });
        contentType = attachment.contentType;
        const stream = (await attachmentBucket()).openDownloadStream(new ObjectId(match[1]));
        const chunks: Buffer[] = [];
        for await (const chunk of stream) chunks.push(Buffer.from(chunk));
        bytes = Buffer.concat(chunks);
      } else {
        const source = await fetch(new URL(settings.logoUrl, request.url), { cache: 'no-store' });
        contentType = source.headers.get('content-type') || '';
        if (!source.ok || !contentType.startsWith('image/'))
          return NextResponse.json({ error: 'Site logo not found.' }, { status: 404 });
        bytes = Buffer.from(await source.arrayBuffer());
      }
      const image = `data:${contentType};base64,${bytes.toString('base64')}`;
      const response = new ImageResponse(
        React.createElement(
          'div',
          {
            style: {
              alignItems: 'center',
              background: settings.colors.paper || '#fbfcfa',
              display: 'flex',
              height: '100%',
              justifyContent: 'center',
              padding: '88px',
              width: '100%',
            },
          },
          React.createElement('img', {
            src: image,
            style: { height: '100%', objectFit: 'contain', width: '100%' },
          }),
        ),
        { height: 512, width: 512 },
      );
      response.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      return response;
    }
    if (!match) return NextResponse.json({ error: 'Site logo is not a stored upload.' }, { status: 404 });
    const attachment = await (await collection<any>('attachments')).findOne({ id: match[1] });
    if (!attachment || !attachment.contentType.startsWith('image/')) return NextResponse.json({ error: 'Site logo not found.' }, { status: 404 });
    const stream = (await attachmentBucket()).openDownloadStream(new ObjectId(match[1]));
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, { headers: { 'Content-Type': attachment.contentType, 'Content-Disposition': 'inline', 'Cache-Control': 'public, max-age=300' } });
  } catch { return NextResponse.json({ error: 'Unable to load site logo.' }, { status: 404 }); }
}
