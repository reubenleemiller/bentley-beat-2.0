import { ObjectId } from "mongodb";
import { attachmentBucket, collection, getDb } from "./db";
import { getSiteSettings } from "./site-settings";

const uploadPattern = /\/api\/uploads\/([a-f0-9]{24})/gi;
const day = 24 * 60 * 60 * 1000;
const retention = {
  uploadSafetyWindow: day,
  softDeletedContent: 30 * day,
  terminalNotifications: 90 * day,
  exhaustedNotifications: 30 * day,
  deliveryHistory: 400 * day,
};

export async function cleanupUnusedData(now = new Date()) {
  const uploadCutoff = new Date(now.getTime() - retention.uploadSafetyWindow);
  const deletedContentCutoff = new Date(
    now.getTime() - retention.softDeletedContent,
  );
  const terminalNotificationCutoff = new Date(
    now.getTime() - retention.terminalNotifications,
  );
  const exhaustedNotificationCutoff = new Date(
    now.getTime() - retention.exhaustedNotifications,
  );
  const deliveryCutoff = new Date(now.getTime() - retention.deliveryHistory);
  const [
    attachments,
    posts,
    boards,
    users,
    subscriptions,
    bookmarks,
    notifications,
    digestDeliveries,
    auditDigestDeliveries,
    passwordResets,
    emailVerifications,
    staffInvitations,
    chatMessages,
    threadSubscriptions,
    typingIndicators,
  ] = await Promise.all([
    collection<any>("attachments"),
    collection<any>("posts"),
    collection<any>("boards"),
    collection<any>("users"),
    collection<any>("subscriptions"),
    collection<any>("bookmarks"),
    collection<any>("notifications"),
    collection<any>("digestDeliveries"),
    collection<any>("auditDigestDeliveries"),
    collection<any>("passwordResets"),
    collection<any>("emailVerifications"),
    collection<any>("staffInvitations"),
    collection<any>("chatMessages"),
    collection<any>("threadSubscriptions"),
    collection<any>("typingIndicators"),
  ]);
  const counts: Record<string, number> = {};
  const remove = async (
    name: string,
    operation: Promise<{ deletedCount?: number }>,
  ) => {
    counts[name] = (await operation).deletedCount || 0;
  };

  // Give staff a 30-day recovery window for soft-deleted content, then remove it
  // along with records that can only refer to that content.
  const expiredBoardIds = (
    await boards
      .find(
        { deletedAt: { $lte: deletedContentCutoff } },
        { projection: { id: 1 } },
      )
      .toArray()
  )
    .map((board) => board.id)
    .filter(Boolean);
  const expiredPostIds = (
    await posts
      .find(
        {
          $or: [
            { deletedAt: { $lte: deletedContentCutoff } },
            ...(expiredBoardIds.length
              ? [{ boardId: { $in: expiredBoardIds } }]
              : []),
          ],
        },
        { projection: { id: 1 } },
      )
      .toArray()
  )
    .map((post) => post.id)
    .filter(Boolean);
  if (expiredPostIds.length)
    await Promise.all([
      remove("removedPosts", posts.deleteMany({ id: { $in: expiredPostIds } })),
      remove(
        "removedPostBookmarks",
        bookmarks.deleteMany({ postId: { $in: expiredPostIds } }),
      ),
      remove(
        "removedPostNotifications",
        notifications.deleteMany({ postId: { $in: expiredPostIds } }),
      ),
      remove(
        "removedPostDeliveries",
        digestDeliveries.deleteMany({ postIds: { $in: expiredPostIds } }),
      ),
      remove(
        "removedPostChatMessages",
        chatMessages.deleteMany({ postId: { $in: expiredPostIds } }),
      ),
      remove(
        "removedPostThreadSubscriptions",
        threadSubscriptions.deleteMany({ postId: { $in: expiredPostIds } }),
      ),
      remove(
        "removedPostTypingIndicators",
        typingIndicators.deleteMany({ postId: { $in: expiredPostIds } }),
      ),
    ]);
  if (expiredBoardIds.length)
    await Promise.all([
      remove(
        "removedBoards",
        boards.deleteMany({ id: { $in: expiredBoardIds } }),
      ),
      remove(
        "removedBoardSubscriptions",
        subscriptions.deleteMany({ boardId: { $in: expiredBoardIds } }),
      ),
      remove(
        "removedBoardNotifications",
        notifications.deleteMany({ boardId: { $in: expiredBoardIds } }),
      ),
    ]);
  // Unclaimed administrator invites create a real account only so the generated
  // password can be used immediately. Remove that account once its one-week
  // invitation/password window has passed.
  await remove(
    "removedExpiredTemporaryAdmins",
    users.deleteMany({
      temporaryPassword: true,
      temporaryPasswordExpiresAt: { $lte: now },
    }),
  );

  const references = new Set<string>();
  const collectReferences = (html: unknown) => {
    if (typeof html !== "string") return;
    for (const match of html.matchAll(uploadPattern))
      references.add(match[1].toLowerCase());
  };

  const [activePosts, activeBoards, activeUsers, siteSettings] =
    await Promise.all([
      posts
        .find(
          { deletedAt: { $exists: false } },
          { projection: { id: 1, contentHtml: 1 } },
        )
        .toArray(),
      boards
        .find(
          { deletedAt: { $exists: false } },
          { projection: { id: 1, description: 1 } },
        )
        .toArray(),
      users.find({}, { projection: { id: 1, avatarUrl: 1 } }).toArray(),
      getSiteSettings(),
    ]);
  // Soft-deleted records remain recoverable until the retention window ends.
  // Their assets must remain available throughout that window.
  const [retainedPosts, retainedBoards, retainedMessages] = await Promise.all([
    posts.find({}, { projection: { contentHtml: 1 } }).toArray(),
    boards.find({}, { projection: { description: 1 } }).toArray(),
    chatMessages.find({}, { projection: { body: 1, authorAvatarUrl: 1 } }).toArray(),
  ]);
  retainedPosts.forEach((post) => collectReferences(post.contentHtml));
  retainedBoards.forEach((board) => collectReferences(board.description));
  retainedMessages.forEach((message) => {
    collectReferences(message.body);
    collectReferences(message.authorAvatarUrl);
  });
  activePosts.forEach((post) => collectReferences(post.contentHtml));
  activeBoards.forEach((board) => collectReferences(board.description));
  activeUsers.forEach((user) => collectReferences(user.avatarUrl));
  collectReferences(siteSettings?.bannerHtml);

  const logoMatch = siteSettings?.logoUrl?.match(
    /^\/api\/uploads\/([a-f0-9]{24})$/i,
  );
  if (logoMatch) references.add(logoMatch[1].toLowerCase());

  const userIds = activeUsers.map((user) => user.id).filter(Boolean);
  const boardIds = activeBoards.map((board) => board.id).filter(Boolean);
  const referencedPostIds = new Set(activePosts.map((post) => post.id));
  const postIds = [...referencedPostIds];
  await Promise.all([
    remove(
      "removedOrphanSubscriptions",
      subscriptions.deleteMany({
        $or: [{ userId: { $nin: userIds } }, { boardId: { $nin: boardIds } }],
      }),
    ),
    remove(
      "removedOrphanBookmarks",
      bookmarks.deleteMany({
        $or: [{ userId: { $nin: userIds } }, { postId: { $nin: postIds } }],
      }),
    ),
    remove(
      "removedOrphanNotifications",
      notifications.deleteMany({
        $or: [
          { recipientId: { $nin: userIds } },
          { boardId: { $exists: true, $nin: boardIds } },
          { postId: { $exists: true, $nin: postIds } },
        ],
      }),
    ),
    remove(
      "removedOrphanChatMessages",
      chatMessages.deleteMany({
        // Covers soft-deleted posts/boards as well as interrupted cascades.
        $or: [{ postId: { $nin: postIds } }, { authorId: { $nin: userIds } }],
      }),
    ),
    remove(
      "removedOrphanThreadSubscriptions",
      threadSubscriptions.deleteMany({
        $or: [{ postId: { $nin: postIds } }, { userId: { $nin: userIds } }],
      }),
    ),
    remove(
      "removedOrphanTypingIndicators",
      typingIndicators.deleteMany({
        $or: [
          { postId: { $nin: postIds } },
          { userId: { $nin: userIds } },
          { expiresAt: { $lte: now } },
        ],
      }),
    ),
    remove(
      "removedOldNotifications",
      notifications.deleteMany({
        $or: [
          {
            status: { $in: ["read", "delivered"] },
            createdAt: { $lt: terminalNotificationCutoff },
          },
          {
            status: { $in: ["failed", "queued"] },
            attempts: { $gte: 5 },
            createdAt: { $lt: exhaustedNotificationCutoff },
          },
        ],
      }),
    ),
    remove(
      "removedOldDigestDeliveries",
      digestDeliveries.deleteMany({
        $or: [
          { userId: { $nin: userIds } },
          { createdAt: { $lt: deliveryCutoff } },
        ],
      }),
    ),
    remove(
      "removedOldAuditDigestDeliveries",
      auditDigestDeliveries.deleteMany({
        $or: [
          { userId: { $nin: userIds } },
          { createdAt: { $lt: deliveryCutoff } },
        ],
      }),
    ),
    remove(
      "removedPasswordResets",
      passwordResets.deleteMany({
        $or: [
          { userId: { $nin: userIds } },
          { expiresAt: { $lte: now } },
          { usedAt: { $exists: true }, createdAt: { $lt: uploadCutoff } },
        ],
      }),
    ),
    remove(
      "removedEmailVerifications",
      emailVerifications.deleteMany({
        $or: [
          { userId: { $nin: userIds } },
          { expiresAt: { $lte: now } },
          { usedAt: { $exists: true }, createdAt: { $lt: uploadCutoff } },
        ],
      }),
    ),
    remove(
      "removedInvitations",
      staffInvitations.deleteMany({
        $or: [
          { expiresAt: { $lte: now } },
          { usedAt: { $exists: true }, createdAt: { $lt: uploadCutoff } },
        ],
      }),
    ),
  ]);

  const oldMetadata = await attachments
    .find({ createdAt: { $lt: uploadCutoff } })
    .toArray();
  const bucket = await attachmentBucket();
  let removedAttachments = 0;
  for (const attachment of oldMetadata) {
    const id = attachment.id || attachment.gridFsId?.toHexString?.();
    const gridFsId = attachment.gridFsId?.toHexString?.() || attachment.id;
    if (!id || !gridFsId || references.has(String(id).toLowerCase()) || references.has(String(gridFsId).toLowerCase())) continue;
    const fileId = new ObjectId(gridFsId);
    const db = await getDb();
    const storedFile = await db.collection("attachments.files").findOne({ _id: fileId }, { projection: { _id: 1 } });
    if (storedFile) await bucket.delete(fileId);
    await attachments.deleteOne({ id: attachment.id });
    removedAttachments++;
  }

  const remainingMetadata = await attachments
    .find({}, { projection: { id: 1, gridFsId: 1 } })
    .toArray();
  const knownFiles = new Set(
    remainingMetadata.map((attachment) =>
      String(
        attachment.gridFsId?.toHexString?.() || attachment.id,
      ).toLowerCase(),
    ),
  );
  let removedGridFsFiles = 0;
  for (const file of await bucket
    .find({ uploadDate: { $lt: uploadCutoff } })
    .toArray()) {
    const id = file._id.toHexString().toLowerCase();
    if (knownFiles.has(id) || references.has(id)) continue;
    try {
      await bucket.delete(file._id);
      removedGridFsFiles++;
    } catch {
      /* Continue cleaning other orphaned files. */
    }
  }

  // Only remove old orphan chunks. New chunks can precede their file record
  // while an upload is still in progress.
  const db = await getDb();
  const fileIds = (
    await db
      .collection("attachments.files")
      .find({}, { projection: { _id: 1 } })
      .toArray()
  ).map((file) => file._id);
  await remove(
    "removedGridFsChunks",
    db
      .collection("attachments.chunks")
      .deleteMany({
        _id: { $type: "objectId", $lt: ObjectId.createFromTime(Math.floor(uploadCutoff.getTime() / 1000)) },
        ...(fileIds.length ? { files_id: { $nin: fileIds } } : {}),
      }),
  );

  return { ...counts, removedAttachments, removedGridFsFiles };
}
