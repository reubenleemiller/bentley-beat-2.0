import { collection } from "./db";
import { postEmailHtml, sendPostEmail } from "./email";
import { sendPushNotification, unreadPushBadgeCount } from "./push";

type PostLike = {
  id: string;
  boardId: string;
  authorId: string;
  authorName: string;
  title: string;
  searchText: string;
  pinned?: boolean;
};
type BoardLike = { id: string; name: string };

export async function queueImmediateNotifications(
  post: PostLike,
  board: BoardLike,
) {
  const subscriptions = await (
    await collection<any>("subscriptions")
  )
    .find({ boardId: board.id, notificationFrequency: "immediate" })
    .toArray();
  const users = await collection<any>("users");
  const notifications = await collection<any>("notifications");
  for (const subscription of subscriptions.filter(
    (item) => item.userId !== post.authorId,
  )) {
    const recipient = await users.findOne({
      id: subscription.userId,
      status: "active",
    });
    if (!recipient) continue;
    const notification = {
      id: crypto.randomUUID(),
      recipientId: recipient.id,
      recipientEmail: recipient.email,
      boardId: board.id,
      postId: post.id,
      type: "new_post",
      deliveryMethod:
        recipient.notificationDelivery === "push" ? "push" : "email",
      status: "pending",
      createdAt: new Date(),
    };
    const result = await notifications.updateOne(
      { recipientId: recipient.id, postId: post.id, type: "new_post" },
      { $setOnInsert: notification },
      { upsert: true },
    );
    if (!result.upsertedCount) continue;
    await deliverImmediateNotification(
      notification,
      post,
      board,
      notifications,
    );
  }
}

export async function retryQueuedNotifications(limit = 100) {
  const notifications = await collection<any>("notifications");
  const users = await collection<any>("users");
  const posts = await collection<any>("posts");
  const boards = await collection<any>("boards");
  const pending = await notifications
    .find({
      type: "new_post",
      status: { $in: ["pending", "queued"] },
      $or: [{ attempts: { $lt: 5 } }, { attempts: { $exists: false } }],
      $and: [
        {
          $or: [
            { nextAttemptAt: { $exists: false } },
            { nextAttemptAt: { $lte: new Date() } },
          ],
        },
      ],
    })
    .sort({ createdAt: 1 })
    .limit(limit)
    .toArray();
  let delivered = 0;
  for (const notification of pending) {
    const [recipient, post, board] = await Promise.all([
      users.findOne({ id: notification.recipientId, status: "active" }),
      posts.findOne({
        id: notification.postId,
        status: "published",
        deletedAt: { $exists: false },
      }),
      boards.findOne({
        id: notification.boardId,
        deletedAt: { $exists: false },
      }),
    ]);
    if (!recipient || !post || !board) continue;
    const deliveryMethod =
      recipient.notificationDelivery === "push" ? "push" : "email";
    if (notification.deliveryMethod !== deliveryMethod) {
      notification.deliveryMethod = deliveryMethod;
      await notifications.updateOne(
        { id: notification.id },
        { $set: { deliveryMethod } },
      );
    }
    const ok = await deliverImmediateNotification(
      notification,
      post,
      board,
      notifications,
    );
    if (ok) delivered++;
  }
  return { delivered, attempted: pending.length };
}

async function deliverImmediateNotification(
  notification: any,
  post: PostLike,
  board: BoardLike,
  notifications: any,
) {
  try {
    if (notification.deliveryMethod === "push") {
      const result = await sendPushNotification(notification.recipientId, {
        title: `${board.name}: ${post.title}`,
        body: `${post.authorName} shared an update in ${board.name}.`,
        url: `/?board=${encodeURIComponent(board.id)}&post=${encodeURIComponent(post.id)}`,
        tag: `post-${post.id}`,
        badgeCount: await unreadPushBadgeCount(notification.recipientId),
      });
      if (!result.delivered)
        throw new Error(
          result.configured
            ? "No active push subscription is available."
            : "Push notifications are not configured.",
        );
      await notifications.updateOne(
        { id: notification.id },
        {
          $set: { status: "delivered", deliveredAt: new Date() },
          $inc: { attempts: 1 },
        },
      );
      return true;
    }
    const result = await sendPostEmail(
      notification.recipientEmail,
      `${board.name}: ${post.title}`,
      await postEmailHtml({
        boardName: board.name,
        title: post.title,
        author: post.authorName,
        preview: post.searchText.slice(0, 240),
        boardId: board.id,
        postId: post.id,
        pinned: post.pinned,
      }),
    );
    await notifications.updateOne(
      { id: notification.id },
      {
        $set: { status: "delivered", deliveredAt: new Date() },
        $inc: { attempts: 1 },
      },
    );
    console.info("new_post_email_accepted", {
      postId: post.id,
      recipientId: notification.recipientId,
      emailId: (result as any).data?.id,
    });
    return true;
  } catch (error) {
    await notifications.updateOne(
      { id: notification.id },
      {
        $set: {
          status: "queued",
          lastError:
            error instanceof Error
              ? error.message
              : "Email provider unavailable",
          nextAttemptAt: new Date(Date.now() + 15 * 60 * 1000),
        },
        $inc: { attempts: 1 },
      },
    );
    console.error("new_post_email_failed", {
      postId: post.id,
      recipientId: notification.recipientId,
      message:
        error instanceof Error ? error.message : "Unknown email delivery error",
    });
    return false;
  }
}
