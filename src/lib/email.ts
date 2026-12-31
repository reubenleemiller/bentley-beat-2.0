import { Resend } from "resend";
import { getSiteSettings } from "./site-settings";

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.URL ||
  process.env.DEPLOY_PRIME_URL ||
  "http://localhost:8888";

async function currentSiteName() {
  try {
    return (await getSiteSettings()).name;
  } catch {
    return process.env.NEXT_PUBLIC_SITE_NAME || "Staffroom";
  }
}

function client() {
  if (!process.env.RESEND_API_KEY)
    throw new Error("RESEND_API_KEY is not configured.");
  return new Resend(process.env.RESEND_API_KEY);
}

function fallbackLink(link: string) {
  const safeLink = escapeHtml(link);
  return `<p style="color:#718087;font-size:11px;line-height:1.5;margin:18px 0 0">If the button does not work, copy and paste this link into your browser:</p><p style="font-size:11px;line-height:1.5;word-break:break-all;margin:5px 0 0"><a href="${safeLink}" style="color:#238985">${safeLink}</a></p>`;
}

export async function postEmailHtml(input: {
  boardName: string;
  title: string;
  author: string;
  preview: string;
  boardId: string;
  postId: string;
  pinned?: boolean;
}) {
  const siteName = await currentSiteName();
  const link = `${appUrl}/?board=${encodeURIComponent(input.boardId)}&post=${encodeURIComponent(input.postId)}`;
  return `<div style="font-family:Times New Roman,Times,serif;color:#19353d;max-width:600px;margin:auto"><div style="padding:24px 0;border-bottom:1px solid #e4e9e7"><strong style="font-size:20px">${escapeHtml(siteName)}</strong><span style="float:right;color:#718087;font-size:12px">${escapeHtml(input.boardName)}</span></div><div style="padding:28px 0"><div style="color:#238985;font-size:11px;text-transform:uppercase;letter-spacing:.1em;font-weight:bold">${input.pinned ? "Pinned announcement" : "New post"}</div><h1 style="font-size:24px;margin:10px 0">${escapeHtml(input.title)}</h1><p style="color:#718087;font-size:13px">${escapeHtml(input.author)} shared an update in ${escapeHtml(input.boardName)}.</p><p style="font-size:14px;line-height:1.6">${escapeHtml(input.preview)}</p><a href="${escapeHtml(link)}" style="display:inline-block;background:#e77c61;color:#fff;text-decoration:none;padding:12px 16px;border-radius:6px;font-weight:bold;font-size:12px">Read the full post</a>${fallbackLink(link)}</div><div style="border-top:1px solid #e4e9e7;padding-top:16px;color:#718087;font-size:11px">Manage your board notifications in ${escapeHtml(siteName)}.</div></div>`;
}

export async function sendPostEmail(to: string, subject: string, html: string) {
  const siteName = await currentSiteName();
  const result = await client().emails.send({
    from: process.env.EMAIL_FROM || `${siteName} <onboarding@resend.dev>`,
    to,
    subject,
    html,
  });
  if (result.error)
    throw new Error(result.error.message || "Resend rejected the email.");
  return result;
}

export async function threadReplyEmailHtml(input: {
  boardName: string;
  boardId: string;
  postId: string;
  postTitle: string;
  authorName: string;
  reply: string;
}) {
  const siteName = await currentSiteName();
  const link = `${appUrl}/?board=${encodeURIComponent(input.boardId)}&post=${encodeURIComponent(input.postId)}`;
  const initials =
    input.authorName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "✦";
  return `<div style="margin:0;padding:28px 16px;background:#f3f8f6;font-family:Times New Roman,Times,serif;color:#19353d"><div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #dce8e5;border-radius:16px;overflow:hidden;box-shadow:0 12px 30px rgba(17,42,48,.10)"><div style="padding:22px 26px;background:#1d6263;color:#fff"><div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;opacity:.78">New reply · ${escapeHtml(input.boardName)}</div><div style="margin-top:8px;font-size:23px;font-weight:700">The conversation is growing ✦</div></div><div style="padding:25px 26px"><p style="margin:0;color:#718087;font-size:13px;line-height:1.55"><strong style="color:#19353d">${escapeHtml(input.authorName)}</strong> replied to <strong style="color:#19353d">${escapeHtml(input.postTitle)}</strong>.</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:20px 0;border:1px solid #e4ece9;border-radius:10px;background:#fbfdfc"><tr><td width="31" valign="middle" style="padding:14px 0 14px 14px"><div style="width:31px;height:31px;line-height:31px;border-radius:50%;background:#c5e8e1;color:#1c625f;text-align:center;font-size:10px;font-weight:700">${escapeHtml(initials)}</div></td><td valign="middle" style="padding:14px 14px 14px 11px"><p style="margin:0;color:#40575a;font-size:13px;line-height:1.55">${escapeHtml(input.reply)}</p></td></tr></table><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 16px;border-radius:8px;background:#e77c61;color:#fff;font-size:13px;font-weight:700;text-decoration:none">Open conversation →</a>${fallbackLink(link)}<p style="margin:22px 0 0;color:#8b9999;font-size:11px;line-height:1.5">You received this because you follow this conversation or its message board in ${escapeHtml(siteName)}.</p></div></div></div>`;
}

export async function sendVerificationEmail(
  to: string,
  name: string,
  token: string,
) {
  const siteName = await currentSiteName();
  const link = `${appUrl}/api/auth/verify?token=${encodeURIComponent(token)}`;
  const html = `<div style="font-family:Times New Roman,Times,serif;color:#19353d;max-width:600px;margin:auto"><div style="padding:24px 0;border-bottom:1px solid #e4e9e7"><strong style="font-size:20px">${escapeHtml(siteName)}</strong></div><div style="padding:28px 0"><div style="color:#238985;font-size:11px;text-transform:uppercase;letter-spacing:.1em;font-weight:bold">Verify your email</div><h1 style="font-size:24px;margin:10px 0">Welcome to ${escapeHtml(siteName)}, ${escapeHtml(name)}</h1><p style="font-size:14px;line-height:1.6;color:#718087">Please verify your school email address before signing in.</p><a href="${escapeHtml(link)}" style="display:inline-block;background:#e77c61;color:#fff;text-decoration:none;padding:12px 16px;border-radius:6px;font-weight:bold;font-size:12px">Verify email address</a>${fallbackLink(link)}<p style="font-size:11px;color:#718087;margin-top:22px">This link expires in 24 hours. If you did not create this account, you can ignore this email.</p></div></div>`;
  return client().emails.send({
    from: process.env.EMAIL_FROM || `${siteName} <onboarding@resend.dev>`,
    to,
    subject: `Verify your ${siteName} email address`,
    html,
  });
}

export async function sendInviteEmail(
  to: string,
  token: string,
  role: "teacher" | "admin" = "teacher",
  temporaryPassword?: string,
) {
  const siteName = await currentSiteName();
  const link = `${appUrl}/invite/${encodeURIComponent(token)}`;
  const isAdmin = role === "admin";
  const credentials = temporaryPassword
    ? `<div style="margin:18px 0;padding:14px;border-radius:8px;background:#f4fbf9"><div style="font-size:11px;color:#718087;margin-bottom:5px">Your temporary sign-in</div><div style="font-size:13px;color:#19353d">Email: <strong>${escapeHtml(to)}</strong><br>Password: <strong style="font-family:monospace">${escapeHtml(temporaryPassword)}</strong></div></div><p style="font-size:12px;line-height:1.5;color:#718087">You can use these credentials at the sign-in page, or use the secure link below instead. Change the temporary password after your first sign-in.</p>`
    : `<p style="font-size:14px;line-height:1.6;color:#718087">Set your name and password to activate your teacher account, then you can sign in to the staff dashboard.</p>`;
  const html = `<div style="font-family:Times New Roman,Times,serif;color:#19353d;max-width:600px;margin:auto"><div style="padding:24px 0;border-bottom:1px solid #e4e9e7"><strong style="font-size:20px">${escapeHtml(siteName)}</strong></div><div style="padding:28px 0"><div style="color:#238985;font-size:11px;text-transform:uppercase;letter-spacing:.1em;font-weight:bold">${isAdmin ? "Administrator" : "Staff"} invitation</div><h1 style="font-size:24px;margin:10px 0">You’ve been invited to ${escapeHtml(siteName)}</h1>${credentials}<a href="${escapeHtml(link)}" style="display:inline-block;background:#e77c61;color:#fff;text-decoration:none;padding:12px 16px;border-radius:6px;font-weight:bold;font-size:12px">${isAdmin ? "Sign in with secure link" : "Accept invitation"}</a>${fallbackLink(link)}<p style="font-size:11px;color:#718087;margin-top:22px">This link expires in 7 days and can be used once. If you were not expecting it, you can ignore this email.</p></div></div>`;
  return client().emails.send({
    from: process.env.EMAIL_FROM || `${siteName} <onboarding@resend.dev>`,
    to,
    subject: `${isAdmin ? "Administrator" : "Staff"} invitation to ${siteName}`,
    html,
  });
}

export async function sendPasswordResetEmail(
  to: string,
  name: string,
  token: string,
) {
  const siteName = await currentSiteName();
  const link = `${appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  const html = `<div style="font-family:Times New Roman,Times,serif;color:#19353d;max-width:600px;margin:auto"><div style="padding:24px 0;border-bottom:1px solid #e4e9e7"><strong style="font-size:20px">${escapeHtml(siteName)}</strong></div><div style="padding:28px 0"><div style="color:#238985;font-size:11px;text-transform:uppercase;letter-spacing:.1em;font-weight:bold">Password reset</div><h1 style="font-size:24px;margin:10px 0">Reset your ${escapeHtml(siteName)} password</h1><p style="font-size:14px;line-height:1.6;color:#718087">Hi ${escapeHtml(name)}, use the button below to choose a new password.</p><a href="${escapeHtml(link)}" style="display:inline-block;background:#e77c61;color:#fff;text-decoration:none;padding:12px 16px;border-radius:6px;font-weight:bold;font-size:12px">Reset password</a>${fallbackLink(link)}<p style="font-size:11px;color:#718087;margin-top:22px">This link expires in one hour and can only be used once. If you did not request this, you can ignore this email.</p></div></div>`;
  const result = await client().emails.send({
    from: process.env.EMAIL_FROM || `${siteName} <onboarding@resend.dev>`,
    to,
    subject: `Reset your ${siteName} password`,
    html,
  });
  if (result.error)
    throw new Error(
      result.error.message || "Resend rejected the password reset email.",
    );
  return result;
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[character] || character,
  );
}
