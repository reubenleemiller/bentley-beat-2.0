import { MongoClient, Db, Collection, Document, GridFSBucket } from "mongodb";

const uri = process.env.MONGODB_URI;
const globalForMongo = globalThis as unknown as {
  mongoPromise?: Promise<MongoClient>;
  indexPromise?: Promise<void>;
};

function getClientPromise() {
  if (!uri)
    throw new Error(
      "MONGODB_URI is not configured. Add it to your environment before using persistence.",
    );
  if (!globalForMongo.mongoPromise)
    globalForMongo.mongoPromise = new MongoClient(uri, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
      socketTimeoutMS: 10000,
      maxPoolSize: 10,
    }).connect();
  return globalForMongo.mongoPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClientPromise();
  const db = client.db(process.env.MONGODB_DB || "staffroom");
  if (!globalForMongo.indexPromise) {
    globalForMongo.indexPromise = Promise.all([
      db.collection("users").createIndex({ email: 1 }, { unique: true }),
      db.collection("users").createIndex({ googleSub: 1 }, { unique: true, sparse: true }),
      db
        .collection("boards")
        .createIndex({ name: "text", description: "text" }),
      db.collection("boards").createIndex({ schoolYearId: 1, archived: 1 }),
      db.collection("posts").createIndex({ boardId: 1, publishedAt: -1 }),
      db.collection("posts").createIndex({ title: "text", searchText: "text" }),
      db
        .collection("subscriptions")
        .createIndex({ userId: 1, boardId: 1 }, { unique: true }),
      db
        .collection("notifications")
        .createIndex({ recipientId: 1, status: 1, createdAt: -1 }),
      db.collection("pushSubscriptions").createIndex({ endpoint: 1 }, { unique: true }),
      db.collection("pushSubscriptions").createIndex({ userId: 1 }),
      db
        .collection("digestDeliveries")
        .createIndex({ userId: 1, periodKey: 1 }, { unique: true }),
      db
        .collection("auditDigestDeliveries")
        .createIndex({ userId: 1, periodKey: 1 }, { unique: true }),
      db.collection("siteSettings").createIndex({ id: 1 }, { unique: true }),
      db
        .collection("emailVerifications")
        .createIndex({ tokenHash: 1 }, { unique: true }),
      db
        .collection("emailVerifications")
        .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db
        .collection("passwordResets")
        .createIndex({ tokenHash: 1 }, { unique: true }),
      db
        .collection("passwordResets")
        .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db
        .collection("staffInvitations")
        .createIndex({ tokenHash: 1 }, { unique: true }),
      db.collection("staffInvitations").createIndex({ email: 1 }),
      db
        .collection("staffInvitations")
        .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db.collection("attachments").createIndex({ postId: 1, createdAt: -1 }),
      db
        .collection("bookmarks")
        .createIndex({ userId: 1, postId: 1 }, { unique: true }),
      db.collection("chatMessages").createIndex({ postId: 1, createdAt: 1 }),
      db.collection("chatMessages").createIndex({ boardId: 1, createdAt: -1 }),
      db
        .collection("threadSubscriptions")
        .createIndex({ postId: 1, userId: 1 }, { unique: true }),
      db
        .collection("typingIndicators")
        .createIndex({ postId: 1, userId: 1 }, { unique: true }),
      db
        .collection("typingIndicators")
        .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ]).then(() => undefined);
  }
  await globalForMongo.indexPromise;
  return db;
}

export async function collection<T extends Document = Document>(
  name: string,
): Promise<Collection<T>> {
  return (await getDb()).collection<T>(name);
}

export async function attachmentBucket() {
  return new GridFSBucket(await getDb(), { bucketName: "attachments" });
}

export async function ensureIndexes() {
  await getDb();
}
