import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { hashPassword, setSession } from "@/lib/auth";
import { collection } from "@/lib/db";

const schema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  password: z.string().min(10).max(128).optional(),
});

async function assignInvitationBoards(
  userId: string,
  boardIds: string[] | undefined,
) {
  const ids = [...new Set(boardIds || [])];
  if (!ids.length) return;
  const activeBoards = await (
    await collection<any>("boards")
  )
    .find(
      {
        id: { $in: ids },
        deletedAt: { $exists: false },
        archived: { $ne: true },
      },
      { projection: { id: 1 } },
    )
    .toArray();
  const now = new Date();
  await Promise.all(
    activeBoards.map(async (board) =>
      (await collection<any>("subscriptions")).updateOne(
        { userId, boardId: board.id },
        {
          $setOnInsert: {
            id: crypto.randomUUID(),
            userId,
            boardId: board.id,
            notificationFrequency: "immediate",
            createdAt: now,
            lastVisitedAt: null,
          },
        },
        { upsert: true },
      ),
    ),
  );
}

export async function GET(
  _: Request,
  { params }: { params: { token: string } },
) {
  const tokenHash = crypto
    .createHash("sha256")
    .update(params.token)
    .digest("hex");
  const invitation = await (
    await collection<any>("staffInvitations")
  ).findOne(
    { tokenHash, usedAt: { $exists: false }, expiresAt: { $gt: new Date() } },
    { projection: { role: 1, temporaryUserId: 1 } },
  );
  if (!invitation)
    return NextResponse.json(
      { error: "This invitation is invalid or has expired." },
      { status: 404 },
    );
  return NextResponse.json({
    role: invitation.role || "teacher",
    temporaryAccount: Boolean(invitation.temporaryUserId),
  });
}

export async function POST(
  request: Request,
  { params }: { params: { token: string } },
) {
  try {
    const input = schema.parse(await request.json());
    const tokenHash = crypto
      .createHash("sha256")
      .update(params.token)
      .digest("hex");
    const invitations = await collection<any>("staffInvitations");
    const invitation = await invitations.findOne({
      tokenHash,
      usedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    });
    if (!invitation)
      return NextResponse.json(
        { error: "This invitation is invalid or has expired." },
        { status: 400 },
      );
    const users = await collection<any>("users");
    if (invitation.temporaryUserId) {
      const user = await users.findOne({
        id: invitation.temporaryUserId,
        email: invitation.email,
        role: "admin",
        status: "active",
      });
      if (!user)
        return NextResponse.json(
          { error: "This administrator invitation is no longer available." },
          { status: 400 },
        );
      await users.updateOne(
        { id: user.id },
        {
          $set: {
            ...(input.name ? { name: input.name } : {}),
            updatedAt: new Date(),
          },
          $unset: { temporaryPassword: "", temporaryPasswordExpiresAt: "" },
        },
      );
      await assignInvitationBoards(user.id, invitation.boardIds);
      await invitations.updateOne(
        { id: invitation.id },
        {
          $set: {
            usedAt: new Date(),
            acceptedBy: user.id,
            magicLinkUsedAt: new Date(),
          },
        },
      );
      await (
        await collection("auditLogs")
      ).insertOne({
        id: crypto.randomUUID(),
        administratorId: invitation.invitedBy,
        action: "admin_invitation_magic_link_accept",
        resourceId: user.id,
        createdAt: new Date(),
      });
      await setSession({
        id: user.id,
        email: user.email,
        name: input.name || user.name,
        role: user.role,
        status: user.status,
      });
      return NextResponse.json(
        {
          user: {
            id: user.id,
            name: input.name || user.name,
            email: user.email,
            role: user.role,
          },
        },
        { status: 201 },
      );
    }
    if (!input.name || !input.password)
      return NextResponse.json(
        {
          error:
            "Name and password are required to accept this staff invitation.",
        },
        { status: 400 },
      );
    if (await users.findOne({ email: invitation.email }))
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 },
      );
    const nameParts = input.name.trim().split(/\s+/);
    const firstName = nameParts.shift() || "";
    const lastName = nameParts.join(" ");
    const user = {
      id: crypto.randomUUID(),
      name: input.name,
      firstName,
      lastName,
      email: invitation.email,
      passwordHash: await hashPassword(input.password),
      role:
        invitation.role === "admin" ? ("admin" as const) : ("teacher" as const),
      staffRole:
        invitation.staffRole ||
        (invitation.role === "admin" ? "Administrator" : "Teacher"),
      status: "active" as const,
      timezone: "America/Edmonton",
      emailVerifiedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await users.insertOne(user);
    await assignInvitationBoards(user.id, invitation.boardIds);
    await invitations.updateOne(
      { id: invitation.id },
      { $set: { usedAt: new Date(), acceptedBy: user.id } },
    );
    await (
      await collection("auditLogs")
    ).insertOne({
      id: crypto.randomUUID(),
      administratorId: invitation.invitedBy,
      action:
        user.role === "admin"
          ? "admin_invitation_accept"
          : "staff_invitation_accept",
      resourceId: user.id,
      createdAt: new Date(),
    });
    await setSession({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
    });
    return NextResponse.json(
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
      { status: 201 },
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to accept this invitation." },
      { status: 400 },
    );
  }
}
