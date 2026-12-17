import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";
import { z } from "zod";

const schema = z.object({
  userId: z.string(),
  role: z.enum(["teacher", "admin"]).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  staffRole: z.string().trim().max(60).optional(),
});

export async function GET() {
  try {
    const user = await requireUser();
    if (user.role !== "admin")
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 },
      );
    return NextResponse.json({
      users: await (
        await collection<any>("users")
      )
        .find({}, { projection: { passwordHash: 0 } })
        .sort({ name: 1 })
        .toArray(),
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to load users." },
      { status: 401 },
    );
  }
}
export async function PATCH(request: Request) {
  try {
    const actor = await requireUser();
    if (actor.role !== "admin")
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 },
      );
    const input = schema.parse(await request.json());
    const update: any = { updatedAt: new Date() };
    if (input.role) update.role = input.role;
    if (input.status) update.status = input.status;
    if (input.staffRole !== undefined)
      update.staffRole =
        input.staffRole ||
        (input.role === "admin" ? "Administrator" : "Teacher");
    await (
      await collection("users")
    ).updateOne({ id: input.userId }, { $set: update });
    await (
      await collection("auditLogs")
    ).insertOne({
      id: crypto.randomUUID(),
      administratorId: actor.id,
      action: "user_account_update",
      affectedUserId: input.userId,
      newValue: update,
      createdAt: new Date(),
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Unable to update user." },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireUser();
    if (actor.role !== "admin")
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 },
      );
    const input = z
      .object({
        userId: z.string().optional(),
        userIds: z.array(z.string()).min(1).max(100).optional(),
      })
      .refine(
        (value) => value.userId || value.userIds?.length,
        "A user selection is required.",
      )
      .parse(await request.json());
    const ids = [...new Set(input.userIds || [input.userId as string])];
    if (ids.includes(actor.id))
      return NextResponse.json(
        { error: "You cannot remove your own administrator account." },
        { status: 400 },
      );
    const users = await collection<any>("users");
    const targets = await users.find({ id: { $in: ids } }).toArray();
    if (targets.length !== ids.length)
      return NextResponse.json(
        { error: "One or more staff accounts could not be found." },
        { status: 404 },
      );
    const activeAdmins = await users.countDocuments({
      role: "admin",
      status: "active",
    });
    if (
      activeAdmins -
        targets.filter(
          (target) => target.role === "admin" && target.status === "active",
        ).length <
      1
    )
      return NextResponse.json(
        { error: "The last active administrator cannot be removed." },
        { status: 400 },
      );
    const boards = await collection<any>("boards");
    for (const target of targets)
      if (
        await boards.countDocuments({
          ownerId: target.id,
          deletedAt: { $exists: false },
        })
      )
        return NextResponse.json(
          {
            error: `Transfer or delete ${target.name}'s boards before removing the account.`,
          },
          { status: 400 },
        );
    const now = new Date();
    for (const target of targets) {
      await (
        await collection("auditLogs")
      ).insertOne({
        id: crypto.randomUUID(),
        administratorId: actor.id,
        action: "user_account_delete",
        affectedUserId: target.id,
        previousValue: {
          name: target.name,
          email: target.email,
          role: target.role,
          status: target.status,
        },
        createdAt: now,
      });
      await users.deleteOne({ id: target.id });
      await Promise.all([
        (await collection("subscriptions")).deleteMany({ userId: target.id }),
        (await collection("notifications")).deleteMany({
          recipientId: target.id,
        }),
        (await collection("bookmarks")).deleteMany({ userId: target.id }),
        (await collection("emailVerifications")).deleteMany({
          userId: target.id,
        }),
      ]);
    }
    return NextResponse.json({ deleted: ids.length });
  } catch {
    return NextResponse.json(
      { error: "Unable to delete user accounts." },
      { status: 400 },
    );
  }
}
