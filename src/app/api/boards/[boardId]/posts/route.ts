import { NextResponse } from 'next/server';
import { getSessionUser, requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { canPublish } from '@/lib/permissions';
import { plainText, sanitizeHtml } from '@/lib/sanitize';
import { sendPostEmail, postEmailHtml } from '@/lib/email';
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
    if (!canPublish(board, user)) return NextResponse.json({ error: 'This board is archived or locked.' }, { status: 403 });
    const now = new Date();
    const safeHtml = sanitizeHtml(input.contentHtml);
    const post = { id: crypto.randomUUID(), boardId: board.id, authorId: user.id, authorName: user.name, title: input.title, contentHtml: safeHtml, searchText: plainText(safeHtml), status: input.status, pinned: false, publishedAt: input.status === 'published' ? now : null, createdAt: now, updatedAt: now };
    await (await collection('posts')).insertOne(post);
    if (input.status === 'published') await queueImmediateNotifications(post, board);
    return NextResponse.json({ post }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof z.ZodError ? 'Please provide a title and message.' : 'Unable to publish post.' }, { status: 400 }); }
}

async function queueImmediateNotifications(post: any, board: any) {
  const [subscriptions, users] = await Promise.all([(await collection<any>('subscriptions')).find({ boardId: board.id, notificationFrequency: 'immediate' }).toArray(), collection<any>('users')]);
  const recipients = subscriptions.filter((subscription) => subscription.userId !== post.authorId);
  for (const subscription of recipients) {
    const recipient = await users.findOne({ id: subscription.userId });
    if (!recipient) continue;
    const notification = { id: crypto.randomUUID(), recipientId: recipient.id, recipientEmail: recipient.email, boardId: board.id, postId: post.id, type: 'new_post', deliveryMethod: 'email', status: 'pending', createdAt: new Date() };
    await (await collection('notifications')).insertOne(notification);
    try { await sendPostEmail(recipient.email, `${board.name}: ${post.title}`, postEmailHtml({ boardName: board.name, title: post.title, author: post.authorName, preview: post.searchText.slice(0, 240), boardId: board.id, postId: post.id })); await (await collection('notifications')).updateOne({ id: notification.id }, { $set: { status: 'delivered', deliveredAt: new Date() } }); } catch { await (await collection('notifications')).updateOne({ id: notification.id }, { $set: { status: 'queued', lastError: 'Email provider not configured or unavailable.' } }); }
  }
}
