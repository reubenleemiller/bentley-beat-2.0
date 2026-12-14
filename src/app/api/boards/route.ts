import { NextResponse } from 'next/server';
import { getSessionUser, requireUser } from '@/lib/auth';
import { collection } from '@/lib/db';
import { z } from 'zod';

const boardSchema = z.object({ name: z.string().min(2).max(100), description: z.string().min(2).max(500), category: z.string().max(40).default('Community'), schoolYearId: z.string().min(1).default('current') });

export async function GET() {
  try {
    const user = await requireUser();
    const boards = await collection<any>('boards');
    const subscriptions = await collection<any>('subscriptions');
    const [items, mine] = await Promise.all([boards.find({ deletedAt: { $exists: false } }).sort({ updatedAt: -1 }).toArray(), subscriptions.find({ userId: user.id }).toArray()]);
    const subscribed = new Set(mine.map((item) => item.boardId));
    return NextResponse.json({ boards: items.map((board) => ({ ...board, subscribed: subscribed.has(board.id) })) });
  } catch (error) { return NextResponse.json({ error: error instanceof Error && error.message === 'UNAUTHORIZED' ? 'Authentication required.' : 'Unable to load boards.' }, { status: 401 }); }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = boardSchema.parse(await request.json());
    const now = new Date();
    const board = { id: crypto.randomUUID(), ...input, originalCreatorId: user.id, ownerId: user.id, archived: false, locked: false, createdAt: now, updatedAt: now };
    await (await collection('boards')).insertOne(board);
    await (await collection('subscriptions')).insertOne({ id: crypto.randomUUID(), userId: user.id, boardId: board.id, notificationFrequency: 'immediate', createdAt: now, lastVisitedAt: now });
    return NextResponse.json({ board }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof z.ZodError ? 'Please provide a name and description.' : 'Unable to create board.' }, { status: 400 }); }
}
