import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { plainText, sanitizeHtml } from '@/lib/sanitize';
import { z } from 'zod';
import { queueImmediateNotifications } from '@/lib/notifications';

const schema = z.object({ boardIds: z.array(z.string()).min(1), title: z.string().min(2).max(180), contentHtml: z.string().min(1).max(100000), pinExpiresAt: z.coerce.date().nullable().optional() });

export async function GET() {
  try {
    const user = await requireUser();
    if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
    const posts = await (await collection<any>('posts')).find({ pinned: true, status: 'published', deletedAt: { $exists: false } }).sort({ publishedAt: -1 }).limit(100).toArray();
    const boards = await collection<any>('boards');
    const announcements = await Promise.all(posts.map(async (post) => ({ id: post.id, boardName: (await boards.findOne({ id: post.boardId }, { projection: { name: 1 } }))?.name || 'Message board', title: post.title, preview: post.searchText, publishedAt: post.publishedAt, expiresAt: post.pinExpiresAt || null })));
    return NextResponse.json({ announcements });
  } catch { return NextResponse.json({ error: 'Unable to load announcement history.' }, { status: 401 }); }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(); if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 }); const input = schema.parse(await request.json()); const boards = await collection<any>('boards'); const safeHtml = sanitizeHtml(input.contentHtml); const now = new Date(); const created: any[] = [];
    for (const boardId of input.boardIds) { const board = await boards.findOne({ id: boardId, archived: { $ne: true }, deletedAt: { $exists: false } }); const year = board?.schoolYearId && board.schoolYearId !== 'current' ? await (await collection<any>('schoolYears')).findOne({ id: board.schoolYearId }) : null; if (!board || year?.archived) continue; const post = { id: crypto.randomUUID(), boardId, authorId: user.id, authorName: user.name, title: input.title, contentHtml: safeHtml, searchText: plainText(safeHtml), status: 'published', pinned: true, pinExpiresAt: input.pinExpiresAt || null, publishedAt: now, createdAt: now, updatedAt: now }; await (await collection('posts')).insertOne(post); await queueImmediateNotifications(post, board); created.push(post); }
    if (!created.length) return NextResponse.json({ error: 'Select at least one active board before publishing.', code: 'NO_ACTIVE_BOARDS' }, { status: 400 });
    await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), administratorId: user.id, action: 'school_wide_announcement', resourceId: created.map((post) => post.id), createdAt: now }); return NextResponse.json({ posts: created }, { status: 201 });
  } catch (error) { console.error('announcement_publish_failed', error instanceof Error ? error.message : 'unknown error'); return NextResponse.json({ error: error instanceof z.ZodError ? 'Provide a title, message, and at least one board.' : 'Unable to publish announcement.', code: error instanceof z.ZodError ? 'INVALID_ANNOUNCEMENT' : 'ANNOUNCEMENT_SERVICE_UNAVAILABLE' }, { status: 400 }); }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
    const input = z.object({ id: z.string().optional(), ids: z.array(z.string()).min(1).max(100).optional() }).refine((value) => value.id || value.ids?.length, 'Select at least one announcement.').parse(await request.json());
    const ids = [...new Set(input.ids || [input.id as string])];
    const posts = await collection<any>('posts');
    const targets = await posts.find({ id: { $in: ids }, pinned: true, status: 'published', deletedAt: { $exists: false } }, { projection: { id: 1 } }).toArray();
    const targetIds = targets.map((target) => target.id);
    if (!targetIds.length) return NextResponse.json({ error: 'No active announcements were found.' }, { status: 404 });
    const now = new Date();
    await posts.updateMany({ id: { $in: targetIds } }, { $set: { deletedAt: now, updatedAt: now } });
    await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), administratorId: user.id, action: 'school_wide_announcement_delete', resourceId: targetIds, createdAt: now });
    return NextResponse.json({ deleted: targetIds.length });
  } catch (error) {
    console.error('announcement_delete_failed', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Unable to delete announcements.' }, { status: 400 });
  }
}
