import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { hashPassword, requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";
import { sendInviteEmail } from "@/lib/email";

const schema = z.object({
  emails: z.array(z.string().email()).min(1).max(100),
  role: z.enum(["teacher", "admin"]).default("teacher"),
  staffRole: z.string().trim().max(60).optional(),
  boardIds: z.array(z.string().uuid()).max(100).default([]),
});

export async function POST(request: Request) {
  try {
    const actor = await requireUser();
    if (actor.role !== "admin")
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 },
      );
    const input = schema.parse(await request.json());
    const emails = [
      ...new Set(input.emails.map((email) => email.trim().toLowerCase())),
    ];
    const users = await collection<any>("users");
    const invitations = await collection<any>("staffInvitations");
    const assignedBoardIds = [...new Set(input.boardIds)];
    if (assignedBoardIds.length) {
      const count = await (
        await collection<any>("boards")
      ).countDocuments({
        id: { $in: assignedBoardIds },
        deletedAt: { $exists: false },
        archived: { $ne: true },
      });
      if (count !== assignedBoardIds.length)
        return NextResponse.json(
          { error: "One or more selected message boards are unavailable." },
          { status: 400 },
        );
    }
    const invited: string[] = [];
    const skipped: string[] = [];
    const failed: string[] = [];
    for (const email of emails) {
      if (await users.findOne({ email })) {
        skipped.push(email);
        continue;
      }
      const rawToken = crypto.randomBytes(32).toString("hex");
      const temporaryPassword =
        input.role === "admin"
          ? crypto.randomBytes(18).toString("base64url")
          : null;
      const temporaryUserId = temporaryPassword ? crypto.randomUUID() : null;
      await invitations.deleteMany({ email });
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      if (temporaryPassword && temporaryUserId) {
        const firstName = email.split("@")[0];
        await users.insertOne({
          id: temporaryUserId,
          name: firstName,
          firstName,
          lastName: "",
          email,
          passwordHash: await hashPassword(temporaryPassword),
          role: "admin",
          staffRole: input.staffRole || "Administrator",
          status: "active",
          temporaryPassword: true,
          temporaryPasswordExpiresAt: expiresAt,
          timezone: "America/Edmonton",
          emailVerifiedAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
      await invitations.insertOne({
        id: crypto.randomUUID(),
        email,
        role: input.role,
        staffRole:
          input.role === "admin"
            ? input.staffRole || "Administrator"
            : input.staffRole || "Teacher",
        boardIds: assignedBoardIds,
        temporaryUserId,
        tokenHash: crypto.createHash("sha256").update(rawToken).digest("hex"),
        invitedBy: actor.id,
        expiresAt,
        createdAt: new Date(),
      });
      try {
        await sendInviteEmail(
          email,
          rawToken,
          input.role,
          temporaryPassword || undefined,
        );
        invited.push(email);
      } catch (error) {
        console.error(
          "staff_invitation_email_failed",
          error instanceof Error ? error.message : "unknown error",
        );
        await invitations.deleteOne({ email });
        if (temporaryUserId) await users.deleteOne({ id: temporaryUserId });
        failed.push(email);
      }
    }
    await (
      await collection("auditLogs")
    ).insertOne({
      id: crypto.randomUUID(),
      administratorId: actor.id,
      action:
        input.role === "admin"
          ? "admin_invitation_send"
          : "staff_invitation_send",
      newValue: {
        invited,
        skipped,
        failed,
        role: input.role,
        staffRole:
          input.staffRole ||
          (input.role === "admin" ? "Administrator" : "Teacher"),
        boardIds: assignedBoardIds,
      },
      createdAt: new Date(),
    });
    return NextResponse.json({ invited, skipped, failed });
  } catch {
    return NextResponse.json(
      { error: "Unable to send staff invitations." },
      { status: 400 },
    );
  }
}
