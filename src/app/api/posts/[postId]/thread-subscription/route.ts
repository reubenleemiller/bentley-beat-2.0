import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";

const subscriptionSchema = z.object({
  enabled: z.boolean(),
  watchedUserIds: z.array(z.string().uuid()).max(200),
  emailAllReplies: z.boolean(),
});

async function getPublishedPost(postId: string) {
  return (await collection<any>("posts")).findOne(
    { id: postId, deletedAt: { $exists: false }, status: "published" },
    { projection: { id: 1, authorId: 1 } },
  );
}

export async function GET(
  _: Request,
  { params }: { params: { postId: string } },
) {
  try {
    const user = await requireUser();
    const post = await getPublishedPost(params.postId);
    if (!post)
      return NextResponse.json(
        { error: "Message board post not found." },
        { status: 404 },
      );
    const subscription = await (
      await collection<any>("threadSubscriptions")
    ).findOne({ postId: post.id, userId: user.id });
    return NextResponse.json({
      subscription: subscription || {
        enabled: post.authorId === user.id,
        watchedUserIds: [],
        emailAllReplies: false,
        originalAuthor: post.authorId === user.id,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Unable to load conversation notifications." },
      {
        status:
          error instanceof Error && error.message === "UNAUTHORIZED"
            ? 401
            : 500,
      },
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: { postId: string } },
) {
  try {
    const user = await requireUser();
    const input = subscriptionSchema.parse(await request.json());
    const post = await getPublishedPost(params.postId);
    if (!post)
      return NextResponse.json(
        { error: "Message board post not found." },
        { status: 404 },
      );
    const watchedUserIds = [
      ...new Set(input.watchedUserIds.filter((id) => id !== user.id)),
    ];
    const validCount = await (
      await collection<any>("users")
    ).countDocuments({ id: { $in: watchedUserIds }, status: "active" });
    if (validCount !== watchedUserIds.length)
      return NextResponse.json(
        { error: "One or more selected staff members are no longer active." },
        { status: 400 },
      );
    const now = new Date();
    await (
      await collection<any>("threadSubscriptions")
    ).updateOne(
      { postId: post.id, userId: user.id },
      {
        $set: {
          enabled: input.enabled,
          watchedUserIds,
          emailAllReplies: input.emailAllReplies,
          originalAuthor: post.authorId === user.id,
          updatedAt: now,
        },
        $setOnInsert: { postId: post.id, userId: user.id, createdAt: now },
      },
      { upsert: true },
    );
    return NextResponse.json({
      ok: true,
      subscription: {
        enabled: input.enabled,
        watchedUserIds,
        emailAllReplies: input.emailAllReplies,
        originalAuthor: post.authorId === user.id,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof z.ZodError
            ? "Check the selected notification recipients."
            : "Unable to save conversation notifications.",
      },
      {
        status:
          error instanceof Error && error.message === "UNAUTHORIZED"
            ? 401
            : 400,
      },
    );
  }
}
