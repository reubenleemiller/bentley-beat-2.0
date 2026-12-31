import { collection } from './db';
import { sendPostEmail } from './email';
import { retryQueuedNotifications } from './notifications';
import { getSiteSettings } from './site-settings';

export async function processDigests(now = new Date()) {
  const siteName = await getSiteName();
  const notificationRetry = await retryQueuedNotifications();
  const subscriptions = await (await collection<any>('subscriptions')).find({ notificationFrequency: 'daily' }).toArray();
  const users = await collection<any>('users'); const boards = await collection<any>('boards'); const posts = await collection<any>('posts'); const notifications = await collection<any>('notifications'); const deliveries = await collection<any>('digestDeliveries');
  let sent = 0;
  const grouped = new Map<string, any[]>();
  for (const subscription of subscriptions) {
    const user = await users.findOne({ id: subscription.userId }, { projection: { email: 1, name: 1, timezone: 1, notificationDelivery: 1 } });
    if (!user) continue;
    // A push-only recipient has deliberately opted out of all board emails.
    // Their immediate dashboard alerts are delivered by the push pipeline.
    if (user.notificationDelivery === 'push') continue;
    const timezone = user.timezone || 'UTC';
    const localParts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(now);
    const local = Object.fromEntries(localParts.map((part) => [part.type, part.value]));
    const digestHour = Number(process.env.DIGEST_DELIVERY_HOUR || 8);
    if (Number(local.hour) !== digestHour) continue;
    const periodKey = `${local.year}-${local.month}-${local.day}`;
    const board = await boards.findOne({ id: subscription.boardId, archived: { $ne: true }, deletedAt: { $exists: false } });
    if (!board) continue;
    const since = subscription.lastDigestAt || new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const recent = await posts.find({ boardId: board.id, status: 'published', publishedAt: { $gt: since } }).sort({ publishedAt: 1 }).toArray();
    const immediatelyDelivered = new Set((await notifications.find({ recipientId: subscription.userId, boardId: board.id, type: 'new_post', status: 'delivered', createdAt: { $gt: since } }, { projection: { postId: 1 } }).toArray()).map((notification) => notification.postId));
    const digestPosts = recent.filter((post) => !immediatelyDelivered.has(post.id));
    if (!digestPosts.length) continue;
    const key = subscription.userId; const list = grouped.get(key) || []; digestPosts.forEach((post) => list.push({ board, post, periodKey })); grouped.set(key, list);
  }
  for (const [userId, items] of Array.from(grouped.entries())) {
    const user = await users.findOne({ id: userId }); if (!user) continue;
    const periodKey = items[0].periodKey;
    const already = await deliveries.findOne({ userId, periodKey, status: 'delivered' }); if (already) continue;
    const sections = Object.values(items.reduce<Record<string, any[]>>((groups, { board, post }) => { (groups[board.id] ||= []).push({ board, post }); return groups; }, {})).map((group) => `<section style="padding:14px 0;border-bottom:1px solid #e4e9e7"><div style="color:#238985;font-size:11px;font-weight:bold;text-transform:uppercase;letter-spacing:.08em">${escape(group[0].board.name)}</div>${group.map(({ post }) => `<article style="padding-top:10px"><div style="color:#b78331;font-size:10px;font-weight:bold">${post.pinned ? 'PINNED ANNOUNCEMENT' : 'NEW POST'}</div><h2 style="font-size:16px;margin:5px 0">${escape(post.title)}</h2><p style="color:#718087;font-size:11px;margin:4px 0">${escape(post.authorName || 'Staff member')} · ${post.publishedAt ? new Date(post.publishedAt).toLocaleString('en-CA') : ''}</p><p style="color:#718087;font-size:12px;line-height:1.5">${escape((post.searchText || '').slice(0, 200))}</p><a href="${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/?board=${encodeURIComponent(post.boardId)}&post=${encodeURIComponent(post.id)}" style="color:#238985;font-size:12px">Read the full post →</a></article>`).join('')}</section>`).join('');
    const delivery = await deliveries.findOneAndUpdate({ userId, periodKey }, { $set: { status: 'pending', postIds: items.map(({ post }) => post.id), updatedAt: now, lastError: null }, $setOnInsert: { id: crypto.randomUUID(), userId, periodKey, createdAt: now } }, { upsert: true, returnDocument: 'after' });
    try { await sendPostEmail(user.email, `Your ${siteName} digest · ${items.length} new ${items.length === 1 ? 'post' : 'posts'}`, `<div style="font-family:Times New Roman,Times,serif;color:#19353d;max-width:600px;margin:auto"><h1 style="font-size:23px">Your ${escape(siteName)} digest</h1><p style="color:#718087;font-size:13px">A quick look at what’s new across your subscribed boards.</p>${sections}<p style="color:#718087;font-size:11px;margin-top:24px">Manage your notification preferences in ${escape(siteName)}.</p></div>`); await deliveries.updateOne({ id: delivery.value?.id || delivery.id }, { $set: { status: 'delivered', deliveredAt: new Date() } }); await (await collection<any>('subscriptions')).updateMany({ userId, notificationFrequency: 'daily' }, { $set: { lastDigestAt: now } }); sent++; } catch (error) { await deliveries.updateOne({ userId, periodKey }, { $set: { status: 'failed', lastError: error instanceof Error ? error.message : 'Delivery failed' } }); }
  }
  const auditSent = await processAuditDigests(now, siteName);
  return { sent, auditSent, notificationRetry };
}

async function processAuditDigests(now: Date, siteName: string) {
  const users = await collection<any>('users'); const logs = await collection<any>('auditLogs'); const deliveries = await collection<any>('auditDigestDeliveries');
  const admins = await users.find({ role: 'admin', status: 'active', auditDigestEnabled: true }).toArray();
  let sent = 0;
  for (const user of admins) {
    const timezone = user.timezone || 'UTC';
    const localParts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(now);
    const local = Object.fromEntries(localParts.map((part) => [part.type, part.value]));
    if (Number(local.hour) !== Number(process.env.DIGEST_DELIVERY_HOUR || 8)) continue;
    const periodKey = `${local.year}-${local.month}-${local.day}`;
    const since = user.lastAuditDigestAt || new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const events = await logs.find({ createdAt: { $gt: since } }).sort({ createdAt: -1 }).limit(100).toArray();
    if (!events.length || await deliveries.findOne({ userId: user.id, periodKey, status: 'delivered' })) continue;
    const delivery = await deliveries.findOneAndUpdate({ userId: user.id, periodKey }, { $set: { status: 'pending', eventIds: events.map((event) => event.id), updatedAt: now }, $setOnInsert: { id: crypto.randomUUID(), userId: user.id, periodKey, createdAt: now } }, { upsert: true, returnDocument: 'after' });
    const rows = events.map((event) => `<tr><td style="padding:8px 0;border-bottom:1px solid #e4e9e7;color:#19353d;font-weight:bold">${escape(event.action.replaceAll('_', ' '))}</td><td style="padding:8px 0;border-bottom:1px solid #e4e9e7;color:#718087;text-align:right">${escape(new Date(event.createdAt).toLocaleString('en-CA'))}</td></tr>`).join('');
    try { await sendPostEmail(user.email, `${siteName} audit digest · ${events.length} ${events.length === 1 ? 'event' : 'events'}`, `<div style="font-family:Times New Roman,Times,serif;color:#19353d;max-width:600px;margin:auto"><h1 style="font-size:23px">Your audit digest</h1><p style="color:#718087;font-size:13px">Here are the recent administrator events in ${escape(siteName)}.</p><table style="width:100%;border-collapse:collapse;font-size:12px">${rows}</table><p style="color:#718087;font-size:11px;margin-top:24px">You can turn this digest off from the Audit log tab in the admin console.</p></div>`); await deliveries.updateOne({ id: delivery.value?.id || delivery.id }, { $set: { status: 'delivered', deliveredAt: new Date() } }); await users.updateOne({ id: user.id }, { $set: { lastAuditDigestAt: now } }); sent++; } catch (error) { await deliveries.updateOne({ id: delivery.value?.id || delivery.id }, { $set: { status: 'failed', lastError: error instanceof Error ? error.message : 'Delivery failed' } }); }
  }
  return sent;
}

function escape(value: string) { return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[character] || character)); }

async function getSiteName() {
  try { return (await getSiteSettings()).name; } catch { return process.env.NEXT_PUBLIC_SITE_NAME || 'Staffroom'; }
}
