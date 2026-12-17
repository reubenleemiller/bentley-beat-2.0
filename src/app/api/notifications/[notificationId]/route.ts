import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";

export async function DELETE(
  _: Request,
  { params }: { params: { notificationId: string } },
) {
  try {
    const user = await requireUser();
    await (
      await collection<any>("notifications")
    ).deleteOne({ id: params.notificationId, recipientId: user.id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: "Unable to remove notification." },
      {
        status:
          error instanceof Error && error.message === "UNAUTHORIZED"
            ? 401
            : 400,
      },
    );
  }
}
