import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';

export async function GET() {
  try {
    await requireUser(); const now = new Date(); const posts = await (await collection<any>('posts')).find({ pinned: true, status: 'published', deletedAt: { $exists: false }, $or: [{ pinExpiresAt: { $exists: false } }, { pinExpiresAt: null }, { pinExpiresAt: { $gt: now } }] }).sort({ publishedAt: -1 }).limit(20).toArray(); const boards = await collection<any>('boards'); const announcements = await Promise.all(posts.map(async (post) => ({ id: post.id, boardId: post.boardId, boardName: (await boards.findOne({ id: post.boardId }, { projection: { name: 1 } }))?.name || 'Message board', title: post.title, preview: post.searchText, contentHtml: post.contentHtml, authorName: post.authorName, publishedAt: post.publishedAt, expiresAt: post.pinExpiresAt || null }))); return NextResponse.json({ announcements });
  } catch { return NextResponse.json({ error: 'Unable to load announcements.' }, { status: 401 }); }
}
