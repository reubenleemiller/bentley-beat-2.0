# Staffroom architecture

Staffroom is a Next.js App Router application designed for Netlify deployment.

## Decisions

- **Next.js route handlers** keep authentication, authorization, MongoDB operations, and Resend delivery on the server. The browser never receives provider credentials.
- **MongoDB Atlas** stores users, boards, posts, subscriptions, notifications, digest deliveries, attachments, school years, and audit logs. UUIDs are used at the application layer so records can be referenced cleanly by Netlify functions and imported between environments.
- **Signed HTTP-only cookies** provide a seven-day session. Passwords are hashed with bcrypt. Every mutating route resolves the session again and checks role/ownership server-side.
- **Tiptap** stores sanitized HTML plus a plain-text search projection. This preserves rich formatting while keeping MongoDB text search fast and safe.
- **Resend** is isolated in `src/lib/email.ts`; notifications are first recorded in MongoDB, then marked delivered or queued/failed. This makes provider failures observable and retries idempotent.
- **Netlify Scheduled Functions** run hourly and group daily subscriptions into one digest per user and period key. A unique `(userId, periodKey)` index prevents duplicate sends when a job is retried.
- **MongoDB GridFS uploads** keep attachments in the same Atlas database, avoiding a second paid storage service or credential. The upload route validates file type and size, stores metadata, and exposes authenticated download/delete routes; no local filesystem is used.
- **Offline workspace** stores only PIN-encrypted local data in IndexedDB. `/offline` is a public app-shell route so a retained local copy can be unlocked after sign-out; it does not grant API access. Pending changes sync only after the same account signs in again, and no password or long-lived refresh credential is stored on the device.

## Local setup

1. Copy `.env.example` to `.env.local` and set `MONGODB_URI`, `MONGODB_DB`, and a long `SESSION_SECRET`.
2. Add Resend and storage credentials before enabling email/file delivery.
3. Run `npm install`, then `npm run dev`.
4. Create and verify an initial account, then call `POST /api/admin/bootstrap` once with `email` and `ADMIN_BOOTSTRAP_TOKEN`. Remove the bootstrap token from the environment afterward.

## Production checklist

- Create MongoDB Atlas network access and a least-privilege application user.
- Verify the sender domain in Resend and set `EMAIL_FROM`.
- Keep attachments within the Atlas storage budget; the application limits uploads to 15 MB per file and should use a dedicated object-storage provider later if the school’s file volume grows.
- Set all `.env.example` values in Netlify, including `CRON_SECRET`.
- Confirm the Netlify Scheduled Function is running and review `digestDeliveries` for delivery status.
- Add the school’s email domain to `ALLOWED_EMAIL_DOMAINS` or use an invitation-only onboarding flow.
- Manually validate PWA installation and the PIN-protected offline flow on supported iOS devices before release, including sign-out retention, same-account sync, and locked/deleted-board write rejection.

## Important security notes

The middleware is default-deny: deployed environments require a signed session cookie. Keep `DEMO_MODE=false` in production; it only exists as a local authentication bypass for development and does not seed fake content. Production data operations require MongoDB-backed sessions.
