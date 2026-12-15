import { Resend } from 'resend';
import { getSiteSettings } from './site-settings';

const appUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.URL || process.env.DEPLOY_PRIME_URL || 'http://localhost:8888';

async function currentSiteName() {
  try { return (await getSiteSettings()).name; } catch { return process.env.NEXT_PUBLIC_SITE_NAME || 'Staffroom'; }
}

function client() {
  if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not configured.');
  return new Resend(process.env.RESEND_API_KEY);
}

function fallbackLink(link: string) {
  const safeLink = escapeHtml(link);
  return `<p style="color:#718087;font-size:11px;line-height:1.5;margin:18px 0 0">If the button does not work, copy and paste this link into your browser:</p><p style="font-size:11px;line-height:1.5;word-break:break-all;margin:5px 0 0"><a href="${safeLink}" style="color:#238985">${safeLink}</a></p>`;
}

export async function postEmailHtml(input: { boardName: string; title: string; author: string; preview: string; boardId: string; postId: string; pinned?: boolean }) {
  const siteName = await currentSiteName();
  const link = `${appUrl}/?board=${encodeURIComponent(input.boardId)}&post=${encodeURIComponent(input.postId)}`;
  return `<div style="font-family:Arial,sans-serif;color:#19353d;max-width:600px;margin:auto"><div style="padding:24px 0;border-bottom:1px solid #e4e9e7"><strong style="font-size:20px">${escapeHtml(siteName)}</strong><span style="float:right;color:#718087;font-size:12px">${escapeHtml(input.boardName)}</span></div><div style="padding:28px 0"><div style="color:#238985;font-size:11px;text-transform:uppercase;letter-spacing:.1em;font-weight:bold">${input.pinned ? 'Pinned announcement' : 'New post'}</div><h1 style="font-size:24px;margin:10px 0">${escapeHtml(input.title)}</h1><p style="color:#718087;font-size:13px">${escapeHtml(input.author)} shared an update in ${escapeHtml(input.boardName)}.</p><p style="font-size:14px;line-height:1.6">${escapeHtml(input.preview)}</p><a href="${escapeHtml(link)}" style="display:inline-block;background:#e77c61;color:#fff;text-decoration:none;padding:12px 16px;border-radius:6px;font-weight:bold;font-size:12px">Read the full post</a>${fallbackLink(link)}</div><div style="border-top:1px solid #e4e9e7;padding-top:16px;color:#718087;font-size:11px">Manage your board notifications in ${escapeHtml(siteName)}.</div></div>`;
}

export async function sendPostEmail(to: string, subject: string, html: string) {
  const siteName = await currentSiteName();
  return client().emails.send({ from: process.env.EMAIL_FROM || `${siteName} <onboarding@resend.dev>`, to, subject, html });
}

export async function sendVerificationEmail(to: string, name: string, token: string) {
  const siteName = await currentSiteName();
  const link = `${appUrl}/api/auth/verify?token=${encodeURIComponent(token)}`;
  const html = `<div style="font-family:Arial,sans-serif;color:#19353d;max-width:600px;margin:auto"><div style="padding:24px 0;border-bottom:1px solid #e4e9e7"><strong style="font-size:20px">${escapeHtml(siteName)}</strong></div><div style="padding:28px 0"><div style="color:#238985;font-size:11px;text-transform:uppercase;letter-spacing:.1em;font-weight:bold">Verify your email</div><h1 style="font-size:24px;margin:10px 0">Welcome to ${escapeHtml(siteName)}, ${escapeHtml(name)}</h1><p style="font-size:14px;line-height:1.6;color:#718087">Please verify your school email address before signing in.</p><a href="${escapeHtml(link)}" style="display:inline-block;background:#e77c61;color:#fff;text-decoration:none;padding:12px 16px;border-radius:6px;font-weight:bold;font-size:12px">Verify email address</a>${fallbackLink(link)}<p style="font-size:11px;color:#718087;margin-top:22px">This link expires in 24 hours. If you did not create this account, you can ignore this email.</p></div></div>`;
  return client().emails.send({ from: process.env.EMAIL_FROM || `${siteName} <onboarding@resend.dev>`, to, subject: `Verify your ${siteName} email address`, html });
}

export async function sendInviteEmail(to: string, token: string) {
  const siteName = await currentSiteName();
  const link = `${appUrl}/invite/${encodeURIComponent(token)}`;
  const html = `<div style="font-family:Arial,sans-serif;color:#19353d;max-width:600px;margin:auto"><div style="padding:24px 0;border-bottom:1px solid #e4e9e7"><strong style="font-size:20px">${escapeHtml(siteName)}</strong></div><div style="padding:28px 0"><div style="color:#238985;font-size:11px;text-transform:uppercase;letter-spacing:.1em;font-weight:bold">Staff invitation</div><h1 style="font-size:24px;margin:10px 0">You’ve been invited to ${escapeHtml(siteName)}</h1><p style="font-size:14px;line-height:1.6;color:#718087">Set your name and password to activate your teacher account, then you can sign in to the staff dashboard.</p><a href="${escapeHtml(link)}" style="display:inline-block;background:#e77c61;color:#fff;text-decoration:none;padding:12px 16px;border-radius:6px;font-weight:bold;font-size:12px">Accept invitation</a>${fallbackLink(link)}<p style="font-size:11px;color:#718087;margin-top:22px">This invitation expires in 7 days. If you were not expecting it, you can ignore this email.</p></div></div>`;
  return client().emails.send({ from: process.env.EMAIL_FROM || `${siteName} <onboarding@resend.dev>`, to, subject: `You’re invited to ${siteName}`, html });
}

export async function sendPasswordResetEmail(to: string, name: string, token: string) {
  const siteName = await currentSiteName();
  const link = `${appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  const html = `<div style="font-family:Arial,sans-serif;color:#19353d;max-width:600px;margin:auto"><div style="padding:24px 0;border-bottom:1px solid #e4e9e7"><strong style="font-size:20px">${escapeHtml(siteName)}</strong></div><div style="padding:28px 0"><div style="color:#238985;font-size:11px;text-transform:uppercase;letter-spacing:.1em;font-weight:bold">Password reset</div><h1 style="font-size:24px;margin:10px 0">Reset your ${escapeHtml(siteName)} password</h1><p style="font-size:14px;line-height:1.6;color:#718087">Hi ${escapeHtml(name)}, use the button below to choose a new password.</p><a href="${escapeHtml(link)}" style="display:inline-block;background:#e77c61;color:#fff;text-decoration:none;padding:12px 16px;border-radius:6px;font-weight:bold;font-size:12px">Reset password</a>${fallbackLink(link)}<p style="font-size:11px;color:#718087;margin-top:22px">This link expires in one hour and can only be used once. If you did not request this, you can ignore this email.</p></div></div>`;
  const result = await client().emails.send({ from: process.env.EMAIL_FROM || `${siteName} <onboarding@resend.dev>`, to, subject: `Reset your ${siteName} password`, html });
  if (result.error) throw new Error(result.error.message || 'Resend rejected the password reset email.');
  return result;
}

function escapeHtml(value: string) { return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[character] || character)); }
