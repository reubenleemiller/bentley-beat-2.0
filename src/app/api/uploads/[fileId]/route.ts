import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { attachmentBucket, collection } from '@/lib/db';
import { ObjectId } from 'mongodb';
import { Readable } from 'node:stream';

export async function GET(_: Request, context: { params: { fileId: string } }) {
  try {
    await requireUser(); const id = new ObjectId(context.params.fileId); const attachment = await (await collection<any>('attachments')).findOne({ id: context.params.fileId }); if (!attachment) return NextResponse.json({ error: 'File not found.' }, { status: 404 });
    const stream = (await attachmentBucket()).openDownloadStream(id); return new NextResponse(Readable.toWeb(stream) as ReadableStream, { headers: { 'Content-Type': attachment.contentType, ...(typeof attachment.fileSize === 'number' ? { 'Content-Length': String(attachment.fileSize) } : {}), 'Content-Disposition': `inline; filename="${attachment.fileName.replace(/"/g, '')}"`, 'Cache-Control': 'private, max-age=3600' } });
  } catch { return NextResponse.json({ error: 'Unable to download file.' }, { status: 404 }); }
}

export async function DELETE(_: Request, context: { params: { fileId: string } }) {
  try {
    const user = await requireUser(); const attachments = await collection<any>('attachments'); const attachment = await attachments.findOne({ id: context.params.fileId }); if (!attachment) return NextResponse.json({ error: 'File not found.' }, { status: 404 }); if (attachment.uploadedBy !== user.id && user.role !== 'admin') return NextResponse.json({ error: 'You cannot delete this file.' }, { status: 403 }); await (await attachmentBucket()).delete(new ObjectId(context.params.fileId)); await attachments.deleteOne({ id: context.params.fileId }); return NextResponse.json({ deleted: true });
  } catch { return NextResponse.json({ error: 'Unable to delete file.' }, { status: 400 }); }
}
