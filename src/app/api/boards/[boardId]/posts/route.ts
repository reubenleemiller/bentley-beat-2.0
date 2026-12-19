import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";
import { canPublish } from "@/lib/permissions";
import { plainText, sanitizeHtml } from "@/lib/sanitize";
import { queueImmediateNotifications } from "@/lib/notifications";
import { z } from "zod";

const postSchema = z.object({
  title: z.string().min(2).max(180),
  contentHtml: z.string().min(1).max(100000),
  status: z.enum(["draft", "published"]).default("published"),
});

export async function GET(
  _: Request,
  context: { params: { boardId: string } },
) {
  try {
    const user = await requireUser();
    const posts = await collection<any>("posts");
    const items = await posts
      .find({
        boardId: context.params.boardId,
        deletedAt: { $exists: false },
        $or: [{ status: "published" }, { authorId: user.id }],
      })
      .sort({ pinned: -1, publishedAt: -1 })
      .toArray();
    const authors = await (
      await collection<any>("users")
    )
      .find(
        {
          id: {
            $in: [
              ...new Set(items.map((item) => item.authorId).filter(Boolean)),
            ],
          },
        },
        { projection: { id: 1, avatarUrl: 1 } },
      )
      .toArray();
    const avatars = new Map(
      authors.map((author) => [author.id, author.avatarUrl || ""]),
    );
    return NextResponse.json({
      posts: items.map((item) => ({
        ...item,
        authorAvatarUrl:
          avatars.get(item.authorId) || item.authorAvatarUrl || "",
      })),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error && error.message === "UNAUTHORIZED"
            ? "Authentication required."
            : "Unable to load posts.",
      },
      {
        status:
          error instanceof Error && error.message === "UNAUTHORIZED"
            ? 401
            : 500,
      },
    );
  }
}
export async function POST(
  request: Request,
  context: { params: { boardId: string } },
) {
  try {
    const user = await requireUser();
    const operationId = request.headers.get("idempotency-key");
    if (operationId && !z.string().uuid().safeParse(operationId).success)
      return NextResponse.json({ error: "Invalid idempotency key." }, { status: 400 });
    const posts = await collection<any>("posts");
    if (operationId) {
      const existing = await posts.findOne({ _id: operationId });
      if (existing)
        return existing.authorId === user.id
          ? NextResponse.json({ post: existing }, { status: 200 })
          : NextResponse.json({ error: "Unable to publish post." }, { status: 409 });
    }
    const input = postSchema.parse(await request.json());
    const board = await (
      await collection<any>("boards")
    ).findOne({ id: context.params.boardId, deletedAt: { $exists: false } });
    if (!board)
      return NextResponse.json({ error: "Board not found." }, { status: 404 });
    const year =
      board.schoolYearId && board.schoolYearId !== "current"
        ? await (
            await collection<any>("schoolYears")
          ).findOne({ id: board.schoolYearId })
        : null;
    if (
      !canPublish(
        { ...board, archived: Boolean(board.archived || year?.archived) },
        user,
      )
    )
      return NextResponse.json(
        { error: "This board is archived or locked." },
        { status: 403 },
      );
    const now = new Date();
    const safeHtml = sanitizeHtml(input.contentHtml);
    const post = {
      ...(operationId ? { _id: operationId } : {}),
      id: operationId || crypto.randomUUID(),
      boardId: board.id,
      authorId: user.id,
      authorName: user.name,
      authorAvatarUrl: user.avatarUrl || "",
      title: input.title,
      contentHtml: safeHtml,
      searchText: plainText(safeHtml),
      status: input.status,
      pinned: false,
      publishedAt: input.status === "published" ? now : null,
      createdAt: now,
      updatedAt: now,
    };
    await posts.insertOne(post);
    // The author starts subscribed to their own thread, but can opt out in its
    // conversation notification settings just like every other participant.
    await (
      await collection("threadSubscriptions")
    ).updateOne(
      { postId: post.id, userId: user.id },
      {
        $setOnInsert: {
          postId: post.id,
          userId: user.id,
          enabled: true,
          watchedUserIds: [],
          emailAllReplies: false,
          originalAuthor: true,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true },
    );
    const attachmentIds = [
      ...safeHtml.matchAll(/\/api\/uploads\/([a-f0-9]{24})/gi),
    ].map((match) => match[1]);
    if (attachmentIds.length)
      await (
        await collection<any>("attachments")
      ).updateMany(
        { id: { $in: attachmentIds }, uploadedBy: user.id, postId: null },
        { $set: { postId: post.id } },
      );
    if (input.status === "published")
      await queueImmediateNotifications(post, board);
    return NextResponse.json({ post }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof z.ZodError
            ? "Please provide a title and message."
            : "Unable to publish post.",
      },
      { status: 400 },
    );
  }
}
