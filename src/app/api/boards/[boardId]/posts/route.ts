import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { canPublish } from '@/lib/permissions';
import { plainText, sanitizeHtml } from '@/lib/sanitize';
import { queueImmediateNotifications } from '@/lib/notifications';
import { z } from 'zod';

const postSchema = z.object({ title: z.string().min(2).max(180), contentHtml: z.string().min(1).max(100000), status: z.enum(['draft', 'published']).default('published') });

export async function GET(_: Request, context: { params: { boardId: string } }) {
  try {
    const user = await requireUser();
    const posts = await collection<any>('posts');
    return NextResponse.json({ posts: await posts.find({ boardId: context.params.boardId, deletedAt: { $exists: false }, $or: [{ status: 'published' }, { authorId: user.id }] }).sort({ pinned: -1, publishedAt: -1 }).toArray() });
  } catch (error) { return NextResponse.json({ error: error instanceof Error && error.message === 'UNAUTHORIZED' ? 'Authentication required.' : 'Unable to load posts.' }, { status: error instanceof Error && error.message === 'UNAUTHORIZED' ? 401 : 500 }); }
}
export async function POST(request: Request, context: { params: { boardId: string } }) {
  try {
    const user = await requireUser();
    const input = postSchema.parse(await request.json());
    const board = await (await collection<any>('boards')).findOne({ id: context.params.boardId, deletedAt: { $exists: false } });
    if (!board) return NextResponse.json({ error: 'Board not found.' }, { status: 404 });
    const year = board.schoolYearId && board.schoolYearId !== 'current' ? await (await collection<any>('schoolYears')).findOne({ id: board.schoolYearId }) : null;
    if (!canPublish({ ...board, archived: Boolean(board.archived || year?.archived) }, user)) return NextResponse.json({ error: 'This board is archived or locked.' }, { status: 403 });
    const now = new Date();
    const safeHtml = sanitizeHtml(input.contentHtml);
    const post = { id: crypto.randomUUID(), boardId: board.id, authorId: user.id, authorName: user.name, title: input.title, contentHtml: safeHtml, searchText: plainText(safeHtml), status: input.status, pinned: false, publishedAt: input.status === 'published' ? now : null, createdAt: now, updatedAt: now };
    await (await collection('posts')).insertOne(post);
    const attachmentIds = [...safeHtml.matchAll(/\/api\/uploads\/([a-f0-9]{24})/gi)].map((match) => match[1]);
    if (attachmentIds.length) await (await collection<any>('attachments')).updateMany({ id: { $in: attachmentIds }, uploadedBy: user.id, postId: null }, { $set: { postId: post.id } });
    if (input.status === 'published') await queueImmediateNotifications(post, board);
    return NextResponse.json({ post }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof z.ZodError ? 'Please provide a title and message.' : 'Unable to publish post.' }, { status: 400 }); }
}
