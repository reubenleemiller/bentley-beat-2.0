import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { attachmentBucket, collection } from '@/lib/db';
import { ObjectId } from 'mongodb';
import { attachmentTypes, officeTypes } from '@/lib/attachment-types';

export const runtime = 'nodejs';

const allowedTypes = new Set(attachmentTypes);
const maxBytes = 15 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const form = await request.formData();
    const fileValue = form.get('file');
    const file = fileValue && typeof fileValue === 'object' && 'arrayBuffer' in fileValue && typeof fileValue.arrayBuffer === 'function' ? fileValue as File : null;
    const postId = form.get('postId');
    const purpose = form.get('purpose');
    const isProfileAvatar = purpose === 'profile-avatar';
    if (postId && typeof postId === 'string') {
      const post = await (await collection<any>('posts')).findOne({ id: postId, authorId: user.id, deletedAt: { $exists: false } });
      if (!post && user.role !== 'admin') return NextResponse.json({ error: 'You can only attach files to your own posts.' }, { status: 403 });
    }
    if (!file || !allowedTypes.has(file.type) || file.size <= 0 || file.size > maxBytes || (isProfileAvatar && !file.type.startsWith('image/'))) return NextResponse.json({ error: isProfileAvatar ? 'Choose a JPG, PNG, or WebP profile picture up to 15 MB.' : 'File type or size is not allowed. Maximum size is 15 MB.' }, { status: 400 });
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!hasExpectedSignature(file.type, bytes)) return NextResponse.json({ error: 'The file contents do not match the selected file type.' }, { status: 400 });
    const safeName = file.name.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 180) || 'attachment';
    const id = new ObjectId(); const now = new Date(); const bucket = await attachmentBucket();
    const stream = bucket.openUploadStreamWithId(id, safeName, { contentType: file.type, metadata: { uploadedBy: user.id, createdAt: now } });
    stream.end(bytes);
    await new Promise<void>((resolve, reject) => { stream.once('finish', () => resolve()); stream.once('error', reject); });
    const url = `/api/uploads/${id.toHexString()}`;
    await (await collection('attachments')).insertOne({ id: id.toHexString(), gridFsId: id, fileName: safeName, contentType: file.type, fileSize: file.size, uploadedBy: user.id, postId: typeof postId === 'string' ? postId : null, profileUserId: isProfileAvatar ? user.id : null, createdAt: now });
    if (isProfileAvatar) await (await collection('users')).updateOne({ id: user.id }, { $set: { avatarUrl: url, updatedAt: now } });
    return NextResponse.json({ attachment: { id: id.toHexString(), fileName: safeName, contentType: file.type, fileSize: file.size, url } }, { status: 201 });
  } catch { return NextResponse.json({ error: 'Unable to upload file.' }, { status: 400 }); }
}

function hasExpectedSignature(type: string, bytes: Buffer) {
  if (type === 'image/jpeg') return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (type === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (type === 'image/webp') return bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
  if (type === 'application/pdf') return bytes.subarray(0, 5).toString() === '%PDF-';
  if ([officeTypes.docx, officeTypes.xlsx, officeTypes.pptx].some(value => value === type)) return bytes.subarray(0, 2).toString() === 'PK';
  if ([officeTypes.doc, officeTypes.xls, officeTypes.ppt].some(value => value === type)) return bytes.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  return false;
}
