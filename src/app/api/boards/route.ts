import { NextResponse } from "next/server";
import { getSessionUser, requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";
import { plainText, sanitizeHtml } from "@/lib/sanitize";
import { z } from "zod";

const boardSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().min(2).max(5000),
  category: z.string().max(40).default("Community"),
  schoolYearId: z.string().min(1).default("current"),
});

export async function GET() {
  try {
    const user = await requireUser();
    const boards = await collection<any>("boards");
    const subscriptions = await collection<any>("subscriptions");
    const posts = await collection<any>("posts");
    const [items, mine, years] = await Promise.all([
      boards
        .find({ deletedAt: { $exists: false } })
        .sort({ updatedAt: -1 })
        .toArray(),
      subscriptions.find({ userId: user.id }).toArray(),
      (await collection<any>("schoolYears")).find({}).toArray(),
    ]);
    const yearsById = new Map(years.map((year) => [year.id, year]));
    const subscribed = new Set(
      mine
        .filter((item) => item.notificationFrequency !== "none")
        .map((item) => item.boardId),
    );
    const enriched = await Promise.all(
      items.map(async (board) => {
        const subscription = mine.find((item) => item.boardId === board.id);
        const [subscriberCount, unread, latest] = await Promise.all([
          subscriptions.countDocuments({
            boardId: board.id,
            notificationFrequency: { $ne: "none" },
          }),
          posts.countDocuments({
            boardId: board.id,
            status: "published",
            deletedAt: { $exists: false },
            ...(subscription?.lastReadAt
              ? { publishedAt: { $gt: subscription.lastReadAt } }
              : {}),
          }),
          posts.findOne(
            {
              boardId: board.id,
              status: "published",
              deletedAt: { $exists: false },
            },
            { sort: { publishedAt: -1 }, projection: { publishedAt: 1 } },
          ),
        ]);
        const colours = ["mint", "gold", "lilac", "blue", "coral"] as const;
        return {
          id: board.id,
          name: board.name,
          description: board.description,
          category: board.category || "Community",
          owner: board.ownerId === user.id ? user.name : "Staff owner",
          ownerId: board.ownerId,
          schoolYearId: board.schoolYearId,
          initials: board.name
            .split(/\s+/)
            .map((word: string) => word[0])
            .join("")
            .slice(0, 2)
            .toUpperCase(),
          colour:
            colours[
              Math.abs(
                board.id
                  .split("")
                  .reduce(
                    (total: number, character: string) =>
                      total + character.charCodeAt(0),
                    0,
                  ),
              ) % colours.length
            ],
          subscribers: subscriberCount,
          unread,
          lastActivity: latest?.publishedAt
            ? new Date(latest.publishedAt).toLocaleDateString("en-CA", {
                month: "short",
                day: "numeric",
              })
            : "No activity yet",
          subscribed: subscribed.has(board.id),
          notificationFrequency: subscription?.notificationFrequency || "none",
          allThreadReplies: Boolean(subscription?.allThreadReplies),
          archived: Boolean(
            board.archived || yearsById.get(board.schoolYearId)?.archived,
          ),
          locked: Boolean(board.locked),
          createdAt: board.createdAt,
          updatedAt: board.updatedAt,
        };
      }),
    );
    return NextResponse.json({ boards: enriched });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error && error.message === "UNAUTHORIZED"
            ? "Authentication required."
            : "Unable to load boards.",
      },
      { status: 401 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const operationId = request.headers.get("idempotency-key");
    if (operationId && !z.string().uuid().safeParse(operationId).success)
      return NextResponse.json({ error: "Invalid idempotency key." }, { status: 400 });
    const boards = await collection<any>("boards");
    if (operationId) {
      const existing =
        (await boards.findOne({ _id: operationId })) ||
        (await boards.findOne({ id: operationId }));
      if (existing)
        return existing.ownerId === user.id
          ? NextResponse.json({ board: existing }, { status: 200 })
          : NextResponse.json({ error: "Unable to create board." }, { status: 409 });
    }
    const input = boardSchema.parse(await request.json());
    const description = sanitizeHtml(input.description);
    if (plainText(description).length < 2)
      return NextResponse.json(
        { error: "Please provide a board description." },
        { status: 400 },
      );
    if (input.schoolYearId !== "current") {
      const year = await (
        await collection<any>("schoolYears")
      ).findOne({ id: input.schoolYearId });
      if (!year)
        return NextResponse.json(
          { error: "Select a valid school year." },
          { status: 400 },
        );
      if (year.archived)
        return NextResponse.json(
          { error: "New boards must belong to an active school year." },
          { status: 400 },
        );
    }
    const now = new Date();
    const board = {
      ...(operationId ? { _id: operationId } : {}),
      id: operationId || crypto.randomUUID(),
      ...input,
      description,
      originalCreatorId: user.id,
      ownerId: user.id,
      archived: false,
      locked: false,
      createdAt: now,
      updatedAt: now,
    };
    await boards.insertOne(board);
    return NextResponse.json({ board }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof z.ZodError
            ? "Please provide a name and description."
            : "Unable to create board.",
      },
      { status: 400 },
    );
  }
}
