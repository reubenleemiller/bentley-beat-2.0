import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";

const draftSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(["board", "post", "reply"]),
  title: z.string().max(180),
  body: z.string().max(100000),
  boardId: z.string().max(100).optional(),
  postId: z.string().max(100).optional(),
  category: z.string().max(100).optional(),
  schoolYearId: z.string().max(100).optional(),
  updatedAt: z.number().int().nonnegative()
});

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    if (request.headers.get("x-workspace-user") !== user.id)
      return NextResponse.json({ error: "Account changed." }, { status: 409 });
    const drafts = await (await collection("workspaceDrafts")).find({ userId: user.id }).sort({ updatedAt: -1 }).toArray();
    const oldPosts = await (await collection("posts")).find({
      authorId: user.id, status: "draft", deletedAt: { $exists: false }
    }).toArray();
    const current = drafts.map(({ _id, userId, ...draft }) => draft);
    const legacy = oldPosts.filter(post => !current.some(draft => draft.id === post.id)).map(post => ({
      id: post.id, kind: "post", boardId: post.boardId, title: post.title,
      body: post.contentHtml || "", updatedAt: new Date(post.updatedAt || post.createdAt).getTime()
    }));
    return NextResponse.json({ drafts: [...current, ...legacy] }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to load drafts." }, { status: 400 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireUser();
    if (request.headers.get("x-workspace-user") !== user.id)
      return NextResponse.json({ error: "Account changed." }, { status: 409 });
    const draft = draftSchema.parse(await request.json());
    await (await collection("workspaceDrafts")).updateOne(
      { userId: user.id, id: draft.id }, { $set: { ...draft, userId: user.id } }, { upsert: true }
    );
    return NextResponse.json({ saved: true });
  } catch {
    return NextResponse.json({ error: "Unable to save draft." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    if (request.headers.get("x-workspace-user") !== user.id)
      return NextResponse.json({ error: "Account changed." }, { status: 409 });
    const id = z.string().uuid().parse(new URL(request.url).searchParams.get("id"));
    await (await collection("workspaceDrafts")).deleteOne({ userId: user.id, id });
    await (await collection("posts")).deleteOne({ authorId: user.id, id, status: "draft" });
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: "Unable to remove draft." }, { status: 400 });
  }
}
