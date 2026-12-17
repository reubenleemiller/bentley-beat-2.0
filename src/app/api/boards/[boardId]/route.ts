import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";
import { canManageBoard } from "@/lib/permissions";
import { plainText, sanitizeHtml } from "@/lib/sanitize";
import { z } from "zod";

const schema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().min(2).max(5000).optional(),
  category: z.string().max(40).optional(),
  archived: z.boolean().optional(),
  locked: z.boolean().optional(),
  ownerId: z.string().optional(),
  schoolYearId: z.string().min(1).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: { boardId: string } },
) {
  try {
    const user = await requireUser();
    const boards = await collection<any>("boards");
    const board = await boards.findOne({
      id: context.params.boardId,
      deletedAt: { $exists: false },
    });
    if (!board)
      return NextResponse.json({ error: "Board not found." }, { status: 404 });
    if (!canManageBoard(user, board))
      return NextResponse.json(
        { error: "You do not have permission to manage this board." },
        { status: 403 },
      );
    const input = schema.parse(await request.json());
    if (
      (input.ownerId ||
        input.archived !== undefined ||
        input.locked !== undefined ||
        input.schoolYearId !== undefined) &&
      user.role !== "admin"
    )
      return NextResponse.json(
        {
          error:
            "Only administrators can transfer ownership, archive, lock, or reorganize boards.",
        },
        { status: 403 },
      );
    if (input.ownerId) {
      const owner = await (
        await collection<any>("users")
      ).findOne({ id: input.ownerId, role: "teacher", status: "active" });
      if (!owner)
        return NextResponse.json(
          { error: "The new owner must be an active staff account." },
          { status: 400 },
        );
    }
    const description =
      input.description === undefined
        ? undefined
        : sanitizeHtml(input.description);
    const update = {
      ...input,
      ...(description === undefined ? {} : { description }),
      updatedAt: new Date(),
    };
    if (description !== undefined && plainText(description).length < 2)
      return NextResponse.json(
        { error: "Please provide a board description." },
        { status: 400 },
      );
    await boards.updateOne({ id: board.id }, { $set: update });
    if (input.ownerId && input.ownerId !== board.ownerId) {
      const now = new Date();
      await (
        await collection("auditLogs")
      ).insertOne({
        id: crypto.randomUUID(),
        administratorId: user.id,
        action: "board_ownership_transfer",
        resourceId: board.id,
        previousValue: { ownerId: board.ownerId },
        newValue: { ownerId: input.ownerId },
        createdAt: now,
      });
      const newOwner = await (
        await collection<any>("users")
      ).findOne({ id: input.ownerId }, { projection: { email: 1, name: 1 } });
      if (newOwner?.email) {
        await (
          await collection("notifications")
        ).insertOne({
          id: crypto.randomUUID(),
          recipientId: input.ownerId,
          recipientEmail: newOwner.email,
          boardId: board.id,
          type: "ownership_transfer",
          deliveryMethod: "in_app",
          status: "unread",
          message: `You are now responsible for ${board.name}.`,
          createdAt: now,
        });
      }
    }
    return NextResponse.json({ board: { ...board, ...update } });
  } catch {
    return NextResponse.json(
      { error: "Unable to update board." },
      { status: 400 },
    );
  }
}

export async function DELETE(
  _: Request,
  context: { params: { boardId: string } },
) {
  try {
    const user = await requireUser();
    const boards = await collection<any>("boards");
    const board = await boards.findOne({
      id: context.params.boardId,
      deletedAt: { $exists: false },
    });
    if (!board)
      return NextResponse.json({ error: "Board not found." }, { status: 404 });
    if (!canManageBoard(user, board))
      return NextResponse.json(
        { error: "You do not have permission to delete this board." },
        { status: 403 },
      );
    const now = new Date();
    const postIds = (
      await (
        await collection<any>("posts")
      )
        .find({ boardId: board.id }, { projection: { id: 1 } })
        .toArray()
    ).map((post) => post.id);
    const postFilter = postIds.length
      ? { postId: { $in: postIds } }
      : { postId: "__none__" };
    await boards.updateOne(
      { id: board.id },
      { $set: { deletedAt: now, updatedAt: now } },
    );
    await Promise.all([
      (await collection("chatMessages")).deleteMany({ boardId: board.id }),
      (await collection("threadSubscriptions")).deleteMany(postFilter),
      (await collection("typingIndicators")).deleteMany(postFilter),
      (await collection("notifications")).deleteMany({ boardId: board.id }),
    ]);
    await (
      await collection("auditLogs")
    ).insertOne({
      id: crypto.randomUUID(),
      administratorId: user.id,
      action: "board_soft_delete",
      resourceId: board.id,
      createdAt: now,
    });
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json(
      { error: "Unable to delete board." },
      { status: 400 },
    );
  }
}
