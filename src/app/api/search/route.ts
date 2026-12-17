import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { collection } from "@/lib/db";

const postProjection = {
  id: 1,
  title: 1,
  searchText: 1,
  boardId: 1,
  authorName: 1,
  publishedAt: 1,
  pinned: 1,
};

export async function GET(request: Request) {
  try {
    await requireUser();
    const url = new URL(request.url);
    const query = url.searchParams.get("q")?.trim().slice(0, 100) || "";
    const boardId = url.searchParams.get("boardId")?.trim() || "";
    if (!query) return NextResponse.json({ boards: [], posts: [] });

    const [boards, posts, chatMessages] = await Promise.all([
      collection<any>("boards"),
      collection<any>("posts"),
      collection<any>("chatMessages"),
    ]);
    const postFilter = {
      deletedAt: { $exists: false },
      status: "published",
      ...(boardId ? { boardId } : {}),
    };
    const [boardMatches, postMatches, replyMatches] = await Promise.all([
      boardId
        ? Promise.resolve([])
        : boards
            .find({ $text: { $search: query }, deletedAt: { $exists: false } })
            .project({ name: 1, description: 1, score: { $meta: "textScore" } })
            .sort({ score: { $meta: "textScore" } })
            .limit(20)
            .toArray(),
      posts
        .find({ ...postFilter, $text: { $search: query } })
        .project({ ...postProjection, score: { $meta: "textScore" } })
        .sort({ score: { $meta: "textScore" } })
        .limit(50)
        .toArray(),
      chatMessages
        .find({
          deletedAt: { $exists: false },
          ...(boardId ? { boardId } : {}),
          body: { $regex: escapeRegex(query), $options: "i" },
        })
        .project({ id: 1, postId: 1, boardId: 1, body: 1, createdAt: 1 })
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray(),
    ]);
    const replyPreviewByPostId = new Map<string, string>();
    replyMatches.forEach((reply) => {
      if (!replyPreviewByPostId.has(reply.postId))
        replyPreviewByPostId.set(reply.postId, reply.body.slice(0, 180));
    });
    const missingPostIds = [...replyPreviewByPostId.keys()].filter(
      (id) => !postMatches.some((post) => post.id === id),
    );
    const replyPosts = missingPostIds.length
      ? await posts
          .find({ ...postFilter, id: { $in: missingPostIds } })
          .project(postProjection)
          .toArray()
      : [];
    const results = [...postMatches, ...replyPosts]
      .slice(0, 50)
      .map((post) => ({
        ...post,
        replySearchPreview: replyPreviewByPostId.get(post.id) || "",
      }));
    const postsById = new Map(
      [...postMatches, ...replyPosts].map((post) => [post.id, post]),
    );
    const replies = replyMatches
      .map((reply) => {
        const post = postsById.get(reply.postId);
        return post
          ? {
              id: reply.id,
              postId: reply.postId,
              boardId: post.boardId,
              postTitle: post.title,
              body: reply.body,
            }
          : null;
      })
      .filter(Boolean);
    return NextResponse.json({ boards: boardMatches, posts: results, replies });
  } catch {
    return NextResponse.json({ error: "Unable to search." }, { status: 400 });
  }
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
