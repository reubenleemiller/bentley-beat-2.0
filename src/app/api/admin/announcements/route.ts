import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { plainText, sanitizeHtml } from '@/lib/sanitize';
import { z } from 'zod';

const schema = z.object({ boardIds: z.array(z.string()).min(1), title: z.string().min(2).max(180), contentHtml: z.string().min(1).max(100000), pinExpiresAt: z.coerce.date().nullable().optional() });

export async function POST(request: Request) {
  try {
    const user = await requireUser(); if (user.role !== 'admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 }); const input = schema.parse(await request.json()); const boards = await collection<any>('boards'); const safeHtml = sanitizeHtml(input.contentHtml); const now = new Date(); const created: any[] = [];
    for (const boardId of input.boardIds) { const board = await boards.findOne({ id: boardId, archived: { $ne: true }, deletedAt: { $exists: false } }); if (!board) continue; const post = { id: crypto.randomUUID(), boardId, authorId: user.id, authorName: user.name, title: input.title, contentHtml: safeHtml, searchText: plainText(safeHtml), status: 'published', pinned: true, pinExpiresAt: input.pinExpiresAt || null, publishedAt: now, createdAt: now, updatedAt: now }; await (await collection('posts')).insertOne(post); created.push(post); }
    await (await collection('auditLogs')).insertOne({ id: crypto.randomUUID(), administratorId: user.id, action: 'school_wide_announcement', resourceId: created.map((post) => post.id), createdAt: now }); return NextResponse.json({ posts: created }, { status: 201 });
  } catch { return NextResponse.json({ error: 'Unable to publish announcement.' }, { status: 400 }); }
}
