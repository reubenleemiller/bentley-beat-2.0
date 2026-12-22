import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";
import { pushPublicKey } from "@/lib/push";

const subscriptionSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({
    p256dh: z.string().min(1).max(512),
    auth: z.string().min(1).max(512),
  }),
});

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json({
      publicKey: pushPublicKey(),
      pushOnly: user.notificationDelivery === "push",
    });
  } catch {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!pushPublicKey())
      return NextResponse.json({ error: "Push notifications have not been configured." }, { status: 503 });
    const subscription = subscriptionSchema.parse(await request.json());
    const now = new Date();
    await (await collection<any>("pushSubscriptions")).updateOne(
      { endpoint: subscription.endpoint },
      { $set: { ...subscription, userId: user.id, updatedAt: now }, $setOnInsert: { id: crypto.randomUUID(), createdAt: now } },
      { upsert: true },
    );
    await (await collection<any>("users")).updateOne(
      { id: user.id },
      { $set: { notificationDelivery: "push", updatedAt: now } },
    );
    return NextResponse.json({ pushOnly: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof z.ZodError ? "Invalid push subscription." : "Unable to save push notification settings." },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => ({}));
    const endpoint = z.string().url().max(2048).optional().parse(body.endpoint);
    if (endpoint)
      await (await collection<any>("pushSubscriptions")).deleteOne({ userId: user.id, endpoint });
    else await (await collection<any>("pushSubscriptions")).deleteMany({ userId: user.id });
    await (await collection<any>("users")).updateOne(
      { id: user.id },
      { $set: { notificationDelivery: "email", updatedAt: new Date() } },
    );
    return NextResponse.json({ pushOnly: false });
  } catch {
    return NextResponse.json({ error: "Unable to update push notification settings." }, { status: 400 });
  }
}
