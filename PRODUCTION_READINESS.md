# Production readiness review

The repository is a working Staffroom vertical slice, but it is not yet safe to describe as fully production-ready for a real school deployment. This document records what was hardened and what still blocks that claim.

## Hardened in this pass

- Board archive state now follows the school-year archive state, so teachers cannot create, edit, delete, or subscribe to content in archived groupings.
- Board archive, lock, school-year moves, and ownership transfer are administrator-only server-side operations.
- Ownership transfer creates an in-app notification for the new owner and records an audit event.
- Daily digests use a recipient-local calendar day and configurable delivery hour (`DIGEST_DELIVERY_HOUR`), consolidate posts by board, include author/date/pinned state and deep links, and retry failed deliveries.
- Immediate notifications use an idempotent recipient/post key and queued retry processing to avoid duplicate sends.
- Cron access fails closed when `CRON_SECRET` is missing or incorrect.
- Sessions fail closed when `SESSION_SECRET` is missing or too short.
- Rich-text content is stored through an HTML allowlist sanitizer; upload routes validate both declared MIME type and common file signatures.
- Uploads attached through editor embeds are associated with the post after publish.
- Notification drawer reads are persisted server-side.
- Board settings and own-post editing are available in the workspace UI.
- Email deep links now target the actual single-page application and select the linked board/post after sign-in.

## Remaining release gates

1. Add a real rate limiter for login, registration, verification, upload, search, and notification endpoints. A Netlify-compatible distributed store should back it; in-memory limits are not sufficient.
2. Move digest delivery hour and timezone policy into administrator-managed school settings rather than only environment configuration.
3. Finish the global search UI with filters, result highlighting, board/year/author/date sorting, and attachment-name search. The authenticated search route and MongoDB indexes exist, but the top-bar field currently remains board-local in the main workspace.
4. Add automated unit, API authorization, notification idempotency, digest, upload, and browser smoke tests. `npm run build` currently provides the compile/typecheck gate only.
5. Add comment/thread support or remove the reply affordance until that feature exists; reply counts are currently schema-ready but not backed by a comment workflow.
6. Add permanent-deletion cleanup jobs for GridFS attachments. Boards and posts currently use soft deletion, which preserves history but can retain files indefinitely.
7. Add email bounce/complaint handling, provider webhooks, and operational alerting for repeated delivery failures.
8. Use a battle-tested HTML sanitizer package or complete an application security review of the local allowlist before accepting untrusted rich HTML at school scale.
9. Add an explicit data-retention/privacy policy and an administrator workflow for export, account deletion, and school data requests.

Until these gates are addressed and tested against a configured MongoDB Atlas, Resend, and Netlify environment, deploy this as a controlled pilot rather than a general school-wide production release.
