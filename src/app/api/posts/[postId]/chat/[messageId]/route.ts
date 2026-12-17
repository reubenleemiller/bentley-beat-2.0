import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";

const editSchema = z.object({ body: z.string().trim().min(1).max(4000) });

async function getMessage(postId: string, messageId: string) {
  return (await collection<any>("chatMessages")).findOne({
    id: messageId,
    postId,
    deletedAt: { $exists: false },
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: { postId: string; messageId: string } },
) {
  try {
    const user = await requireUser();
    const input = editSchema.parse(await request.json());
    const message = await getMessage(params.postId, params.messageId);
    if (!message)
      return NextResponse.json(
        { error: "Message not found." },
        { status: 404 },
      );
    if (message.authorId !== user.id && user.role !== "admin")
      return NextResponse.json(
        { error: "You cannot edit this message." },
        { status: 403 },
      );
    const updatedAt = new Date();
    await (
      await collection<any>("chatMessages")
    ).updateOne(
      { id: message.id },
      { $set: { body: input.body, updatedAt, editedAt: updatedAt } },
    );
    return NextResponse.json({
      message: { ...message, body: input.body, updatedAt, editedAt: updatedAt },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof z.ZodError
            ? "Enter a message before saving."
            : "Unable to edit message.",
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

export async function DELETE(
  _: Request,
  { params }: { params: { postId: string; messageId: string } },
) {
  try {
    const user = await requireUser();
    const message = await getMessage(params.postId, params.messageId);
    if (!message)
      return NextResponse.json(
        { error: "Message not found." },
        { status: 404 },
      );
    if (message.authorId !== user.id && user.role !== "admin")
      return NextResponse.json(
        { error: "You cannot delete this message." },
        { status: 403 },
      );
    const now = new Date();
    await (
      await collection<any>("chatMessages")
    ).deleteOne({ id: message.id, postId: params.postId });
    await (
      await collection<any>("notifications")
    ).deleteMany({ messageId: message.id });
    await (
      await collection<any>("posts")
    ).updateOne(
      { id: params.postId, replyCount: { $gt: 0 } },
      { $inc: { replyCount: -1 }, $set: { updatedAt: now } },
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: "Unable to delete message." },
      {
        status:
          error instanceof Error && error.message === "UNAUTHORIZED"
            ? 401
            : 400,
      },
    );
  }
}
