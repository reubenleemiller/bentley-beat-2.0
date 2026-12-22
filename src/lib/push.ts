import { sendNotification, setVapidDetails } from "web-push";
import { collection } from "./db";

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  tag?: string;
  badgeCount?: number;
};

type SavedPushSubscription = {
  userId: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

function vapidConfiguration() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return {
    publicKey,
    privateKey,
    subject: process.env.VAPID_SUBJECT || "mailto:admin@example.org",
  };
}

export function pushPublicKey() {
  return vapidConfiguration()?.publicKey || null;
}

export async function unreadPushBadgeCount(userId: string) {
  return (await collection<any>("notifications")).countDocuments({
    recipientId: userId,
    status: { $ne: "read" },
  });
}

export async function sendPushNotification(userId: string, payload: PushPayload) {
  const configuration = vapidConfiguration();
  if (!configuration) return { delivered: 0, configured: false };
  setVapidDetails(
    configuration.subject,
    configuration.publicKey,
    configuration.privateKey,
  );
  const subscriptions = await (
    await collection<SavedPushSubscription>("pushSubscriptions")
  )
    .find({ userId })
    .toArray();
  let delivered = 0;
  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        await sendNotification(subscription, JSON.stringify(payload), {
          TTL: 60 * 60 * 12,
          urgency: "high",
        });
        delivered++;
      } catch (error: any) {
        // Push services explicitly use these statuses when a device has
        // unsubscribed. Do not keep retrying a subscription that cannot work.
        if (error?.statusCode === 404 || error?.statusCode === 410) {
          await (
            await collection<SavedPushSubscription>("pushSubscriptions")
          ).deleteOne({ endpoint: subscription.endpoint });
          return;
        }
        console.error("push_notification_failed", {
          userId,
          statusCode: error?.statusCode,
          message: error instanceof Error ? error.message : "Unknown push error",
        });
      }
    }),
  );
  return { delivered, configured: true };
}
