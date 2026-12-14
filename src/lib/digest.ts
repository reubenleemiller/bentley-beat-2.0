import { collection } from './db';
import { sendPostEmail } from './email';

export async function processDigests(now = new Date()) {
  const subscriptions = await (await collection<any>('subscriptions')).find({ notificationFrequency: 'daily' }).toArray();
  const users = await collection<any>('users'); const boards = await collection<any>('boards'); const posts = await collection<any>('posts'); const notifications = await collection<any>('notifications'); const deliveries = await collection<any>('digestDeliveries');
  const periodKey = now.toISOString().slice(0, 13);
  let sent = 0;
  const grouped = new Map<string, any[]>();
  for (const subscription of subscriptions) {
    const board = await boards.findOne({ id: subscription.boardId, archived: { $ne: true }, deletedAt: { $exists: false } });
    if (!board) continue;
    const since = subscription.lastDigestAt || new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const recent = await posts.find({ boardId: board.id, status: 'published', publishedAt: { $gt: since } }).sort({ publishedAt: 1 }).toArray();
    const immediatelyDelivered = new Set((await notifications.find({ recipientId: subscription.userId, boardId: board.id, type: 'new_post', status: 'delivered', createdAt: { $gt: since } }, { projection: { postId: 1 } }).toArray()).map((notification) => notification.postId));
    const digestPosts = recent.filter((post) => !immediatelyDelivered.has(post.id));
    if (!digestPosts.length) continue;
    const key = subscription.userId; const list = grouped.get(key) || []; digestPosts.forEach((post) => list.push({ board, post })); grouped.set(key, list);
  }
  for (const [userId, items] of Array.from(grouped.entries())) {
    const user = await users.findOne({ id: userId }); if (!user) continue;
    const already = await deliveries.findOne({ userId, periodKey }); if (already) continue;
    const sections = items.map(({ board, post }) => `<div style="padding:14px 0;border-bottom:1px solid #e4e9e7"><div style="color:#238985;font-size:11px;font-weight:bold">${escape(board.name)}</div><h2 style="font-size:16px;margin:6px 0">${escape(post.title)}</h2><p style="color:#718087;font-size:12px;line-height:1.5">${escape(post.searchText.slice(0, 200))}</p></div>`).join('');
    const delivery = { id: crypto.randomUUID(), userId, periodKey, status: 'pending', postIds: items.map(({ post }) => post.id), createdAt: now };
    await deliveries.insertOne(delivery);
    try { await sendPostEmail(user.email, `Your Staffroom digest · ${items.length} new ${items.length === 1 ? 'post' : 'posts'}`, `<div style="font-family:Arial,sans-serif;color:#19353d;max-width:600px;margin:auto"><h1 style="font-size:23px">Your Staffroom digest</h1><p style="color:#718087;font-size:13px">A quick look at what’s new across your subscribed boards.</p>${sections}<p style="color:#718087;font-size:11px;margin-top:24px">Manage your notification preferences in Staffroom.</p></div>`); await deliveries.updateOne({ id: delivery.id }, { $set: { status: 'delivered', deliveredAt: new Date() } }); await (await collection<any>('subscriptions')).updateMany({ userId, notificationFrequency: 'daily' }, { $set: { lastDigestAt: now } }); sent++; } catch (error) { await deliveries.updateOne({ id: delivery.id }, { $set: { status: 'failed', lastError: error instanceof Error ? error.message : 'Delivery failed' } }); }
  }
  return { sent };
}

function escape(value: string) { return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[character] || character)); }
