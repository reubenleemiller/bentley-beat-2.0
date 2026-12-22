import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";
import { sendPostEmail, threadReplyEmailHtml } from "@/lib/email";
import { sendPushNotification, unreadPushBadgeCount } from "@/lib/push";

const messageSchema = z.object({ body: z.string().trim().min(1).max(4000) });
const typingSchema = z.object({ typing: z.boolean() });

export async function GET(
  _: Request,
  { params }: { params: { postId: string } },
) {
  try {
    const user = await requireUser();
    const post = await (
      await collection<any>("posts")
    ).findOne(
      { id: params.postId, deletedAt: { $exists: false }, status: "published" },
      { projection: { id: 1, authorId: 1, boardId: 1 } },
    );
    if (!post)
      return NextResponse.json(
        { error: "Message board post not found." },
        { status: 404 },
      );
    const board = await (
      await collection<any>("boards")
    ).findOne({ id: post.boardId, deletedAt: { $exists: false } });
    if (!board)
      return NextResponse.json(
        { error: "Message board not found." },
        { status: 404 },
      );
    if (board.locked)
      return NextResponse.json(
        { error: "This board is locked." },
        { status: 403 },
      );
    const [messages, typing, subscription] = await Promise.all([
      (await collection<any>("chatMessages"))
        .find({ postId: params.postId, deletedAt: { $exists: false } })
        .sort({ createdAt: 1 })
        .toArray(),
      (await collection<any>("typingIndicators"))
        .find({
          postId: params.postId,
          userId: { $ne: user.id },
          expiresAt: { $gt: new Date() },
        })
        .toArray(),
      (await collection<any>("threadSubscriptions")).findOne({
        postId: params.postId,
        userId: user.id,
      }),
    ]);
    return NextResponse.json({
      messages,
      typing,
      viewerId: user.id,
      subscription: subscription || {
        watchedUserIds: [],
        emailAllReplies: false,
        enabled: post.authorId === user.id,
        originalAuthor: post.authorId === user.id,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Unable to load conversation." },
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
  { params }: { params: { postId: string } },
) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const posts = await collection<any>("posts");
    const post = await posts.findOne({
      id: params.postId,
      deletedAt: { $exists: false },
      status: "published",
    });
    if (!post)
      return NextResponse.json(
        { error: "Message board post not found." },
        { status: 404 },
      );
    const board = await (
      await collection<any>("boards")
    ).findOne({ id: post.boardId, deletedAt: { $exists: false } });
    if (!board)
      return NextResponse.json(
        { error: "Message board not found." },
        { status: 404 },
      );
    if (board.locked)
      return NextResponse.json(
        { error: "This board is locked." },
        { status: 403 },
      );
    if ("typing" in body) {
      const { typing } = typingSchema.parse(body);
      const indicators = await collection<any>("typingIndicators");
      if (typing)
        await indicators.updateOne(
          { postId: params.postId, userId: user.id },
          {
            $set: {
              postId: params.postId,
              userId: user.id,
              name: user.name,
              avatarUrl: user.avatarUrl || "",
              expiresAt: new Date(Date.now() + 7000),
            },
          },
          { upsert: true },
        );
      else
        await indicators.deleteOne({ postId: params.postId, userId: user.id });
      return NextResponse.json({ ok: true });
    }
    const input = messageSchema.parse(body);
    const operationId = request.headers.get("idempotency-key");
    if (operationId && !z.string().uuid().safeParse(operationId).success)
      return NextResponse.json({ error: "Invalid idempotency key." }, { status: 400 });
    const messages = await collection<any>("chatMessages");
    if (operationId) {
      const existing = await messages.findOne({ _id: operationId });
      if (existing)
        return existing.authorId === user.id
          ? NextResponse.json({ message: existing }, { status: 200 })
          : NextResponse.json({ error: "Unable to send message." }, { status: 409 });
    }
    const now = new Date();
    // Existing posts predate thread subscriptions. Ensure their author gets the
    // same default opt-in as authors of new posts, without overriding an opt-out.
    await (
      await collection<any>("threadSubscriptions")
    ).updateOne(
      { postId: post.id, userId: post.authorId },
      {
        $setOnInsert: {
          postId: post.id,
          userId: post.authorId,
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
    const message = {
      ...(operationId ? { _id: operationId } : {}),
      id: operationId || crypto.randomUUID(),
      postId: post.id,
      boardId: post.boardId,
      authorId: user.id,
      authorName: user.name,
      authorAvatarUrl: user.avatarUrl || "",
      body: input.body,
      createdAt: now,
      updatedAt: now,
    };
    await messages.insertOne(message);
    await posts.updateOne(
      { id: post.id },
      { $inc: { replyCount: 1 }, $set: { updatedAt: now } },
    );
    await (
      await collection("typingIndicators")
    ).deleteOne({ postId: post.id, userId: user.id });
    const [threadSubscriptions, boardReplySubscriptions] = await Promise.all([
      (await collection<any>("threadSubscriptions"))
        .find({
          postId: post.id,
          enabled: { $ne: false },
          userId: { $ne: user.id },
        })
        .toArray(),
      (await collection<any>("subscriptions"))
        .find({
          boardId: post.boardId,
          allThreadReplies: true,
          notificationFrequency: { $ne: "none" },
          userId: { $ne: user.id },
        })
        .toArray(),
    ]);
    // A person can follow a particular thread and the entire board at once.
    // Keep one delivery target per person so they never get duplicate alerts.
    const recipientsById = new Map<
      string,
      { threadSubscription?: any; followsAllBoardReplies?: boolean }
    >();
    for (const subscription of threadSubscriptions) {
      recipientsById.set(subscription.userId, {
        threadSubscription: subscription,
      });
    }
    for (const subscription of boardReplySubscriptions) {
      const existing = recipientsById.get(subscription.userId);
      recipientsById.set(subscription.userId, {
        ...existing,
        followsAllBoardReplies: true,
      });
    }
    const users = await collection<any>("users");
    const boardName =
      (
        await (
          await collection<any>("boards")
        ).findOne({ id: post.boardId }, { projection: { name: 1 } })
      )?.name || "Message board";
    const replyEmail = threadReplyEmailHtml({
      boardName,
      boardId: post.boardId,
      postId: post.id,
      postTitle: post.title,
      authorName: user.name,
      reply: input.body,
    });
    for (const [recipientId, target] of recipientsById) {
      const subscription = target.threadSubscription;
      const shouldNotify =
        target.followsAllBoardReplies ||
        subscription?.emailAllReplies ||
        (subscription?.watchedUserIds || []).includes(user.id) ||
        recipientId === post.authorId;
      if (!shouldNotify) continue;
      const recipient = await users.findOne({
        id: recipientId,
        status: "active",
      });
      if (!recipient) continue;
      const notification = {
        id: crypto.randomUUID(),
        recipientId: recipient.id,
        boardId: post.boardId,
        postId: post.id,
        messageId: message.id,
        type: "thread_reply",
        status: "unread",
        authorName: user.name,
        authorAvatarUrl: user.avatarUrl || "",
        messagePreview: input.body.slice(0, 240),
        createdAt: now,
      };
      await (await collection("notifications")).insertOne(notification);
      if (recipient.notificationDelivery === "push") {
        const result = await sendPushNotification(recipient.id, {
          title: `New reply: ${post.title}`,
          body: `${user.name} replied in ${boardName}.`,
          url: `/?board=${encodeURIComponent(post.boardId)}&post=${encodeURIComponent(post.id)}`,
          tag: `reply-${post.id}`,
          badgeCount: await unreadPushBadgeCount(recipient.id),
        });
        await (await collection("notifications")).updateOne(
          { id: notification.id },
          { $set: { deliveryMethod: "push", deliveryStatus: result.delivered ? "delivered" : "queued", deliveredAt: result.delivered ? new Date() : null } },
        );
        continue;
      }
      const shouldEmail =
        target.followsAllBoardReplies ||
        subscription?.emailAllReplies ||
        (subscription?.watchedUserIds || []).includes(user.id);
      if (shouldEmail) {
        try {
          const result = await sendPostEmail(
            recipient.email,
            `New reply: ${post.title}`,
            await replyEmail,
          );
          console.info("thread_reply_email_accepted", {
            postId: post.id,
            recipientId: recipient.id,
            emailId: (result as any).data?.id,
          });
        } catch (error) {
          // Keep the reply and in-app notification, but expose the provider
          // rejection in Netlify/local logs so email configuration can be fixed.
          console.error("thread_reply_email_failed", {
            postId: post.id,
            recipientId: recipient.id,
            message:
              error instanceof Error
                ? error.message
                : "Unknown email delivery error",
          });
        }
      }
    }
    return NextResponse.json({ message }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Unable to send message." },
      { status: 400 },
    );
  }
}
