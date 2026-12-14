import { MongoClient, Db, Collection, Document, GridFSBucket } from 'mongodb';

const uri = process.env.MONGODB_URI;
const globalForMongo = globalThis as unknown as { mongoPromise?: Promise<MongoClient> };

function getClientPromise() {
  if (!uri) throw new Error('MONGODB_URI is not configured. Add it to your environment before using persistence.');
  if (!globalForMongo.mongoPromise) globalForMongo.mongoPromise = new MongoClient(uri).connect();
  return globalForMongo.mongoPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClientPromise();
  return client.db(process.env.MONGODB_DB || 'staffroom');
}

export async function collection<T extends Document = Document>(name: string): Promise<Collection<T>> {
  return (await getDb()).collection<T>(name);
}

export async function attachmentBucket() {
  return new GridFSBucket(await getDb(), { bucketName: 'attachments' });
}

export async function ensureIndexes() {
  const db = await getDb();
  await Promise.all([
    db.collection('users').createIndex({ email: 1 }, { unique: true }),
    db.collection('boards').createIndex({ name: 'text', description: 'text' }),
    db.collection('boards').createIndex({ schoolYearId: 1, archived: 1 }),
    db.collection('posts').createIndex({ boardId: 1, publishedAt: -1 }),
    db.collection('posts').createIndex({ title: 'text', searchText: 'text' }),
    db.collection('subscriptions').createIndex({ userId: 1, boardId: 1 }, { unique: true }),
    db.collection('notifications').createIndex({ recipientId: 1, status: 1, createdAt: -1 }),
    db.collection('digestDeliveries').createIndex({ userId: 1, periodKey: 1 }, { unique: true })
  ]);
}
