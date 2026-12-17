import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";
import { canManagePost } from "@/lib/permissions";
import { sanitizeHtml, plainText } from "@/lib/sanitize";
import { z } from "zod";

const schema = z.object({
  title: z.string().min(2).max(180).optional(),
  contentHtml: z.string().min(1).max(100000).optional(),
  pinned: z.boolean().optional(),
  pinExpiresAt: z.coerce.date().nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: { boardId: string; postId: string } },
) {
  try {
    const user = await requireUser();
    const posts = await collection<any>("posts");
    const post = await posts.findOne({
      id: context.params.postId,
      boardId: context.params.boardId,
      deletedAt: { $exists: false },
    });
    if (!post)
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    const board = await (
      await collection<any>("boards")
    ).findOne({ id: context.params.boardId, deletedAt: { $exists: false } });
    const year =
      board?.schoolYearId && board.schoolYearId !== "current"
        ? await (
            await collection<any>("schoolYears")
          ).findOne({ id: board.schoolYearId })
        : null;
    if (
      user.role !== "admin" &&
      (board?.archived || board?.locked || year?.archived)
    )
      return NextResponse.json(
        { error: "Archived or locked boards are read-only." },
        { status: 403 },
      );
    const input = schema.parse(await request.json());
    if (
      (input.pinned !== undefined || input.pinExpiresAt !== undefined) &&
      user.role !== "admin"
    )
      return NextResponse.json(
        { error: "Only administrators can manage pinned announcements." },
        { status: 403 },
      );
    if (!canManagePost(user, post) && user.role !== "admin")
      return NextResponse.json(
        { error: "You can only edit your own posts." },
        { status: 403 },
      );
    const update: any = { updatedAt: new Date() };
    if (input.title) update.title = input.title;
    if (input.contentHtml) {
      update.contentHtml = sanitizeHtml(input.contentHtml);
      update.searchText = plainText(update.contentHtml);
    }
    if (input.pinned !== undefined) update.pinned = input.pinned;
    if (input.pinExpiresAt !== undefined)
      update.pinExpiresAt = input.pinExpiresAt;
    await posts.updateOne({ id: post.id }, { $set: update });
    return NextResponse.json({ post: { ...post, ...update } });
  } catch {
    return NextResponse.json(
      { error: "Unable to update post." },
      { status: 400 },
    );
  }
}

export async function DELETE(
  _: Request,
  context: { params: { boardId: string; postId: string } },
) {
  try {
    const user = await requireUser();
    const posts = await collection<any>("posts");
    const post = await posts.findOne({
      id: context.params.postId,
      boardId: context.params.boardId,
      deletedAt: { $exists: false },
    });
    if (!post)
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    const board = await (
      await collection<any>("boards")
    ).findOne({ id: context.params.boardId, deletedAt: { $exists: false } });
    const year =
      board?.schoolYearId && board.schoolYearId !== "current"
        ? await (
            await collection<any>("schoolYears")
          ).findOne({ id: board.schoolYearId })
        : null;
    if (
      user.role !== "admin" &&
      (board?.archived || board?.locked || year?.archived)
    )
      return NextResponse.json(
        { error: "Archived or locked boards are read-only." },
        { status: 403 },
      );
    if (!canManagePost(user, post))
      return NextResponse.json(
        { error: "You can only delete your own posts." },
        { status: 403 },
      );
    const now = new Date();
    await posts.updateOne(
      { id: post.id },
      { $set: { deletedAt: now, updatedAt: now } },
    );
    await Promise.all([
      (await collection("chatMessages")).deleteMany({ postId: post.id }),
      (await collection("threadSubscriptions")).deleteMany({ postId: post.id }),
      (await collection("typingIndicators")).deleteMany({ postId: post.id }),
      (await collection("notifications")).deleteMany({ postId: post.id }),
    ]);
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json(
      { error: "Unable to delete post." },
      { status: 400 },
    );
  }
}
