import { Resend } from 'resend';

const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

function client() {
  if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not configured.');
  return new Resend(process.env.RESEND_API_KEY);
}

export function postEmailHtml(input: { boardName: string; title: string; author: string; preview: string; boardId: string; postId: string; pinned?: boolean }) {
  return `<div style="font-family:Arial,sans-serif;color:#19353d;max-width:600px;margin:auto"><div style="padding:24px 0;border-bottom:1px solid #e4e9e7"><strong style="font-size:20px">staffroom</strong><span style="float:right;color:#718087;font-size:12px">${input.boardName}</span></div><div style="padding:28px 0"><div style="color:#238985;font-size:11px;text-transform:uppercase;letter-spacing:.1em;font-weight:bold">${input.pinned ? 'Pinned announcement' : 'New post'}</div><h1 style="font-size:24px;margin:10px 0">${escapeHtml(input.title)}</h1><p style="color:#718087;font-size:13px">${escapeHtml(input.author)} shared an update in ${escapeHtml(input.boardName)}.</p><p style="font-size:14px;line-height:1.6">${escapeHtml(input.preview)}</p><a href="${appUrl}/boards/${encodeURIComponent(input.boardId)}#${encodeURIComponent(input.postId)}" style="display:inline-block;background:#e77c61;color:#fff;text-decoration:none;padding:12px 16px;border-radius:6px;font-weight:bold;font-size:12px">Read the full post</a></div><div style="border-top:1px solid #e4e9e7;padding-top:16px;color:#718087;font-size:11px">Manage your board notifications in Staffroom.</div></div>`;
}

function escapeHtml(value: string) { return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[character] || character)); }

export async function sendPostEmail(to: string, subject: string, html: string) {
  return client().emails.send({ from: process.env.EMAIL_FROM || 'Staffroom <onboarding@resend.dev>', to, subject, html });
}
