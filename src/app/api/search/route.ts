import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';

export async function GET(request: Request) {
  try {
    await requireUser();
    const url = new URL(request.url); const q = url.searchParams.get('q')?.trim(); if (!q) return NextResponse.json({ boards: [], posts: [] });
    const [boards, posts] = await Promise.all([(await collection<any>('boards')).find({ $text: { $search: q }, deletedAt: { $exists: false } }).project({ name: 1, description: 1, score: { $meta: 'textScore' } }).sort({ score: { $meta: 'textScore' } }).limit(20).toArray(), (await collection<any>('posts')).find({ $text: { $search: q }, deletedAt: { $exists: false }, status: 'published' }).project({ title: 1, searchText: 1, boardId: 1, authorName: 1, publishedAt: 1, pinned: 1, score: { $meta: 'textScore' } }).sort({ score: { $meta: 'textScore' } }).limit(50).toArray()]);
    return NextResponse.json({ boards, posts });
  } catch { return NextResponse.json({ error: 'Unable to search.' }, { status: 400 }); }
}
