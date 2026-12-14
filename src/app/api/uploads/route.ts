import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { attachmentBucket, collection } from '@/lib/db';
import { ObjectId } from 'mongodb';

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
const maxBytes = 15 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || !allowedTypes.has(file.type) || file.size <= 0 || file.size > maxBytes) return NextResponse.json({ error: 'File type or size is not allowed. Maximum size is 15 MB.' }, { status: 400 });
    const safeName = file.name.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 180) || 'attachment';
    const id = new ObjectId(); const now = new Date(); const bucket = await attachmentBucket();
    const stream = bucket.openUploadStreamWithId(id, safeName, { contentType: file.type, metadata: { uploadedBy: user.id, createdAt: now } });
    stream.end(Buffer.from(await file.arrayBuffer()));
    await new Promise<void>((resolve, reject) => { stream.once('finish', () => resolve()); stream.once('error', reject); });
    await (await collection('attachments')).insertOne({ id: id.toHexString(), gridFsId: id, fileName: safeName, contentType: file.type, fileSize: file.size, uploadedBy: user.id, postId: typeof form.get('postId') === 'string' ? form.get('postId') : null, createdAt: now });
    return NextResponse.json({ attachment: { id: id.toHexString(), fileName: safeName, contentType: file.type, fileSize: file.size, url: `/api/uploads/${id.toHexString()}` } }, { status: 201 });
  } catch { return NextResponse.json({ error: 'Unable to upload file.' }, { status: 400 }); }
}
