import { ObjectId } from 'mongodb';
import { attachmentBucket, collection } from './db';
import { getSiteSettings } from './site-settings';

const uploadPattern = /\/api\/uploads\/([a-f0-9]{24})/gi;

export async function cleanupUnusedData(now = new Date()) {
  const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const attachments = await collection<any>('attachments');
  const posts = await collection<any>('posts');
  const boards = await collection<any>('boards');
  const references = new Set<string>();
  const collectReferences = (html: unknown) => {
    if (typeof html !== 'string') return;
    for (const match of html.matchAll(uploadPattern)) references.add(match[1].toLowerCase());
  };

  const [activePosts, activeBoards, siteSettings] = await Promise.all([
    posts.find({ deletedAt: { $exists: false } }, { projection: { contentHtml: 1 } }).toArray(),
    boards.find({ deletedAt: { $exists: false } }, { projection: { description: 1 } }).toArray(),
    getSiteSettings().catch(() => null)
  ]);
  activePosts.forEach((post) => collectReferences(post.contentHtml));
  activeBoards.forEach((board) => collectReferences(board.description));
  collectReferences(siteSettings?.bannerHtml);

  const logoMatch = siteSettings?.logoUrl?.match(/^\/api\/uploads\/([a-f0-9]{24})$/i);
  if (logoMatch) references.add(logoMatch[1].toLowerCase());

  const oldMetadata = await attachments.find({ createdAt: { $lt: cutoff } }).toArray();
  const referencedPostIds = new Set(activePosts.map((post) => post.id));
  const bucket = await attachmentBucket();
  let removedAttachments = 0;
  for (const attachment of oldMetadata) {
    const id = attachment.id || attachment.gridFsId?.toHexString?.();
    const gridFsId = attachment.gridFsId?.toHexString?.() || attachment.id;
    if (!id || !gridFsId || references.has(String(id).toLowerCase())) continue;
    if (attachment.postId && referencedPostIds.has(attachment.postId)) continue;
    try { await bucket.delete(new ObjectId(gridFsId)); } catch { /* The GridFS file may already be gone. */ }
    await attachments.deleteOne({ id: attachment.id });
    removedAttachments++;
  }

  const remainingMetadata = await attachments.find({}, { projection: { id: 1, gridFsId: 1 } }).toArray();
  const knownFiles = new Set(remainingMetadata.map((attachment) => String(attachment.gridFsId?.toHexString?.() || attachment.id).toLowerCase()));
  let removedGridFsFiles = 0;
  for (const file of await bucket.find({ uploadDate: { $lt: cutoff } }).toArray()) {
    const id = file._id.toHexString().toLowerCase();
    if (knownFiles.has(id) || references.has(id)) continue;
    try { await bucket.delete(file._id); removedGridFsFiles++; } catch { /* Continue cleaning other orphaned files. */ }
  }

  const [passwordResets, emailVerifications, staffInvitations] = await Promise.all([
    (await collection<any>('passwordResets')).deleteMany({ $or: [{ expiresAt: { $lte: now } }, { usedAt: { $exists: true }, createdAt: { $lt: cutoff } }] }),
    (await collection<any>('emailVerifications')).deleteMany({ $or: [{ expiresAt: { $lte: now } }, { usedAt: { $exists: true }, createdAt: { $lt: cutoff } }] }),
    (await collection<any>('staffInvitations')).deleteMany({ $or: [{ expiresAt: { $lte: now } }, { usedAt: { $exists: true }, createdAt: { $lt: cutoff } }] })
  ]);

  return { removedAttachments, removedGridFsFiles, removedPasswordResets: passwordResets.deletedCount, removedEmailVerifications: emailVerifications.deletedCount, removedInvitations: staffInvitations.deletedCount };
}
