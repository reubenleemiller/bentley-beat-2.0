import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";

export async function GET() {
  try {
    const user = await requireUser();
    const notifications = await (
      await collection<any>("notifications")
    )
      .find({ recipientId: user.id })
      .sort({ createdAt: -1 })
      .limit(30)
      .toArray();
    const boards = await collection<any>("boards");
    const posts = await collection<any>("posts");
    const items = await Promise.all(
      notifications.map(async (notification) => ({
        id: notification.id,
        boardId: notification.boardId,
        type: notification.type,
        status: notification.status,
        createdAt: notification.createdAt,
        authorName: notification.authorName || "",
        authorAvatarUrl: notification.authorAvatarUrl || "",
        preview: notification.messagePreview || "",
        postId: notification.postId,
        boardName:
          (
            await boards.findOne(
              { id: notification.boardId },
              { projection: { name: 1 } },
            )
          )?.name || "Message board",
        postTitle:
          (
            await posts.findOne(
              { id: notification.postId },
              { projection: { title: 1 } },
            )
          )?.title || "New activity",
      })),
    );
    return NextResponse.json({ notifications: items });
  } catch {
    return NextResponse.json(
      { error: "Unable to load notifications." },
      { status: 401 },
    );
  }
}

export async function POST() {
  try {
    const user = await requireUser();
    await (
      await collection<any>("notifications")
    ).updateMany(
      { recipientId: user.id, status: { $in: ["unread", "delivered"] } },
      { $set: { status: "read", readAt: new Date() } },
    );
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Unable to mark notifications read." },
      { status: 400 },
    );
  }
}
