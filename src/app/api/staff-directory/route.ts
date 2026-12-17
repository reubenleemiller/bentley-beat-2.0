import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";

export async function GET() {
  try {
    await requireUser();
    const users = await (
      await collection<any>("users")
    )
      .find(
        { status: "active" },
        {
          projection: {
            id: 1,
            name: 1,
            firstName: 1,
            lastName: 1,
            role: 1,
            avatarUrl: 1,
          },
        },
      )
      .sort({ role: -1, name: 1 })
      .toArray();
    return NextResponse.json({ users });
  } catch {
    return NextResponse.json(
      { error: "Unable to load staff directory." },
      { status: 401 },
    );
  }
}
