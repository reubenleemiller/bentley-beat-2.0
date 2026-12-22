import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';

export async function GET() {
  try {
    const user = await requireUser(); const bookmarks = await (await collection<any>('bookmarks')).find({ userId: user.id }).sort({ createdAt: -1 }).toArray(); const posts = await collection<any>('posts'); const result = [];
    for (const bookmark of bookmarks) { const post = await posts.findOne({ id: bookmark.postId, deletedAt: { $exists: false } }); if (post) result.push(post); }
    return NextResponse.json({ posts: result });
  } catch { return NextResponse.json({ error: 'Unable to load saved posts.' }, { status: 401 }); }
}
