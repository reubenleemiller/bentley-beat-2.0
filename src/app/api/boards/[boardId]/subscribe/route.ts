import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";
import { z } from "zod";

const schema = z.object({
  notificationFrequency: z.enum(["immediate", "daily", "none"]).optional(),
  allThreadReplies: z.boolean().optional(),
});

export async function PUT(
  request: Request,
  context: { params: { boardId: string } },
) {
  try {
    const user = await requireUser();
    const input = schema.parse(await request.json().catch(() => ({})));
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
    if ((board.archived || year?.archived) && user.role !== "admin")
      return NextResponse.json(
        { error: "Archived boards cannot accept new subscriptions." },
        { status: 403 },
      );
    const subscriptions = await collection<any>("subscriptions");
    const existing = await subscriptions.findOne({
      userId: user.id,
      boardId: context.params.boardId,
    });
    if (existing)
      await subscriptions.updateOne(
        { id: existing.id },
        {
          $set: {
            notificationFrequency:
              input.notificationFrequency || existing.notificationFrequency,
            ...(input.allThreadReplies === undefined
              ? {}
              : { allThreadReplies: input.allThreadReplies }),
            updatedAt: new Date(),
          },
        },
      );
    else
      await subscriptions.insertOne({
        id: crypto.randomUUID(),
        userId: user.id,
        boardId: context.params.boardId,
        notificationFrequency: input.notificationFrequency || "immediate",
        allThreadReplies: Boolean(input.allThreadReplies),
        createdAt: new Date(),
        lastVisitedAt: null,
      });
    return NextResponse.json({
      subscribed: true,
      notificationFrequency:
        input.notificationFrequency ||
        existing?.notificationFrequency ||
        "immediate",
      allThreadReplies:
        input.allThreadReplies === undefined
          ? Boolean(existing?.allThreadReplies)
          : input.allThreadReplies,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to update subscription." },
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
    await (
      await collection<any>("subscriptions")
    ).deleteOne({ userId: user.id, boardId: context.params.boardId });
    return NextResponse.json({ subscribed: false });
  } catch {
    return NextResponse.json(
      { error: "Unable to unsubscribe." },
      { status: 400 },
    );
  }
}
