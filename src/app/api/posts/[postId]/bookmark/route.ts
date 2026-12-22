import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';

export async function POST(_: Request, context: { params: { postId: string } }) {
  try { const user = await requireUser(); const posts = await collection<any>('posts'); if (!(await posts.findOne({ id: context.params.postId, status: 'published', deletedAt: { $exists: false } }))) return NextResponse.json({ error: 'Post not found.' }, { status: 404 }); await (await collection<any>('bookmarks')).updateOne({ userId: user.id, postId: context.params.postId }, { $setOnInsert: { id: crypto.randomUUID(), userId: user.id, postId: context.params.postId, createdAt: new Date() } }, { upsert: true }); return NextResponse.json({ saved: true }); } catch { return NextResponse.json({ error: 'Unable to save post.' }, { status: 400 }); }
}

export async function DELETE(_: Request, context: { params: { postId: string } }) {
  try { const user = await requireUser(); await (await collection<any>('bookmarks')).deleteOne({ userId: user.id, postId: context.params.postId }); return NextResponse.json({ saved: false }); } catch { return NextResponse.json({ error: 'Unable to remove saved post.' }, { status: 400 }); }
}
