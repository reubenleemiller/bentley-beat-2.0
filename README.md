# Staffroom

Staffroom is a school staff communication workspace built for organized message boards, announcements, subscriptions, notifications, rich content, and school-year archives.

It is a real Next.js application with MongoDB-backed persistence, server-side authorization, Resend email delivery, MongoDB GridFS uploads, and Netlify-compatible scheduled functions.

> The site name, logo, theme, and workspace banner can be configured by an administrator. “Staffroom” is the default name.

## Features

- Secure email/password authentication with signed, HTTP-only sessions
- Teacher and administrator roles with server-side authorization
- Message boards with owners, subscribers, categories, school years, archive state, and search projections
- Rich-text posts and board descriptions powered by TipTap
- Tables, links, text colors, highlighting, images, attachments, and KaTeX formulas in the editor
- School-wide announcements with announcement history, audited deletion, and bulk management
- Immediate notifications and daily digest delivery through Resend
- Per-board notification preferences
- Optional installed-PWA push notifications, with a push-only delivery preference
- Password reset, email verification, and staff invitation workflows
- Bulk staff invitations with email chips and CSV import
- Admin site settings for name, logo, banner, palette, and custom colors
- Audit log, daily audit digest, account management, board ownership management, and school-year management
- MongoDB GridFS attachment storage with scheduled orphan cleanup
- Responsive desktop and mobile layouts
- Netlify Scheduled Functions for digests and cleanup

## Technology

- Next.js 14 App Router and React 18
- TypeScript
- TipTap
- MongoDB Atlas and MongoDB GridFS
- Resend
- Netlify Functions and Scheduled Functions
- Zod for request validation
- bcryptjs and jose for password/session security
- KaTeX for formula rendering

## Requirements

- Node.js 20 or newer
- npm
- A MongoDB Atlas database
- A Resend account and verified sender domain for email delivery
- Netlify CLI only if you want to test Netlify-specific behavior locally

## Local development

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the environment template:

   ```bash
   cp .env.example .env.local
   ```

3. Set the required values in `.env.local`. At minimum, configure:

   - `MONGODB_URI`
   - `MONGODB_DB`
   - `SESSION_SECRET` with at least 32 characters
   - `RESEND_API_KEY`
   - `EMAIL_FROM`
   - `NEXT_PUBLIC_APP_URL`

4. Start the Next.js development server:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

5. To test Netlify routing and scheduled functions locally:

   ```bash
   npx netlify dev
   ```

   Netlify Dev normally serves the application at [http://localhost:8888](http://localhost:8888). Set `NEXT_PUBLIC_APP_URL` to the URL used in links from local emails.

## Environment variables

All supported variables are documented in [.env.example](./.env.example).
Google sign-in and sign-up are disabled by default. To enable them, configure
`NEXT_PUBLIC_GOOGLE_CLIENT_ID` with a Google OAuth web client ID and set
`GOOGLE_AUTH_ENABLED=true` in the server environment. Add the deployed site and
local development origins to the OAuth client's authorized JavaScript origins.
Google sign-up respects `ALLOWED_EMAIL_DOMAINS`. If the verified Google email
already belongs to an account, the user must enter that account's password to
link Google before signing in.

### Required

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `MONGODB_DB` | Database name |
| `SESSION_SECRET` | Secret used to sign seven-day sessions; use a long random value |
| `RESEND_API_KEY` | Resend API key |
| `EMAIL_FROM` | Verified sender, for example `School Staff <notifications@example.org>` |
| `NEXT_PUBLIC_APP_URL` | Public base URL used in email links |

### Optional

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_NAME` | Default site name before an admin saves branding settings |
| `NEXT_PUBLIC_SITE_LOGO_URL` | Default logo URL |
| `NEXT_PUBLIC_SITE_BANNER_HTML` | Default workspace banner |
| `NEXT_PUBLIC_SITE_THEME` | Default theme preset |
| `DEMO_MODE` | Local-only authentication bypass; keep `false` in any deployed environment |
| `CRON_SECRET` | Secret used to authorize direct scheduled-job calls |
| `DIGEST_DELIVERY_HOUR` | Local recipient hour for daily digest delivery, 0–23 |
| `ADMIN_BOOTSTRAP_TOKEN` | One-time token for creating the first administrator |
| `ALLOWED_EMAIL_DOMAINS` | Comma-separated domains allowed for self-registration |
| `GOOGLE_AUTH_ENABLED` | Enables Google sign-in and sign-up when a client ID is configured |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Google OAuth web client ID used for Drive and sign-in |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | VAPID key pair used for installed-app push notifications |
| `VAPID_SUBJECT` | Contact URI for the VAPID sender, for example `mailto:admin@example.org` |

Generate the VAPID key pair once (`npx web-push generate-vapid-keys`) and add
the three VAPID values to the deployed environment. Once the site has been
installed, each user can enable **App notifications** in Preferences; this
switches their board-notification delivery from email to push on that device.

Never commit `.env`, `.env.local`, API keys, database credentials, session secrets, or bootstrap tokens.

## First administrator

After creating and verifying an account, bootstrap the first administrator once:

```bash
curl -X POST http://localhost:3000/api/admin/bootstrap \
  -H 'content-type: application/json' \
  -H 'x-admin-bootstrap-token: YOUR_ADMIN_BOOTSTRAP_TOKEN' \
  --data '{"email":"admin@example.org"}'
```

Use the correct local base URL when running through Netlify Dev. Remove or rotate `ADMIN_BOOTSTRAP_TOKEN` after the bootstrap operation.

## Email delivery

Email templates are implemented in [src/lib/email.ts](./src/lib/email.ts). They include:

- Email verification
- Password reset
- Staff invitations
- Immediate post notifications

Every button-style email action also includes a visible copy/paste URL fallback. This is useful when a mail client strips button styles or blocks links.

For reliable delivery:

1. Verify the sender domain in Resend.
2. Set `EMAIL_FROM` to an address on that verified domain.
3. Set `NEXT_PUBLIC_APP_URL` to the URL recipients can actually open.
4. In local development, check the Netlify Dev or Next.js server logs when a provider rejects a message.

## Scheduled jobs

Netlify runs two scheduled functions defined in [netlify.toml](./netlify.toml):

| Function | Schedule | Purpose |
| --- | --- | --- |
| `digest` | Hourly | Delivers due daily board and audit digests |
| `cleanup` | Daily at 03:23 UTC | Removes expired tokens and unused/orphaned upload data |

The digest worker uses idempotent delivery records so retries do not intentionally duplicate a digest. The cleanup worker protects files referenced by active posts, boards, and site branding.

## Uploads

Attachments are stored in MongoDB GridFS in the configured Atlas database. The application does not rely on the local filesystem for persistent uploads.

The upload route validates file size, MIME type, and common file signatures. Old metadata and orphaned GridFS files are removed by the scheduled cleanup function after the safety window.

## Architecture

- Server functionality lives in Next.js route handlers under [src/app/api](./src/app/api).
- Authentication and session handling are in [src/lib/auth.ts](./src/lib/auth.ts).
- Database connection pooling, indexes, and GridFS access are in [src/lib/db.ts](./src/lib/db.ts).
- Authorization rules are centralized in [src/lib/permissions.ts](./src/lib/permissions.ts).
- Email delivery is isolated in [src/lib/email.ts](./src/lib/email.ts).
- Rich-text sanitization and plain-text search projections are handled in [src/lib/sanitize.ts](./src/lib/sanitize.ts).
- Netlify functions are in [netlify/functions](./netlify/functions).
- Additional architectural decisions are documented in [ARCHITECTURE.md](./ARCHITECTURE.md).

All protected mutations resolve the current session and enforce role/ownership rules on the server. Frontend visibility is not used as an authorization boundary.

## Validation

Run the production build before committing:

```bash
npm run build
```

Useful additional checks:

```bash
npx tsc --noEmit --pretty false
git diff --check
npm run lint
```

The repository currently uses the production build as its primary compile/type validation gate. Add automated authorization, upload, notification, digest, and browser smoke tests before treating a deployment as a broad production release.

## Production checklist

Before opening the application to a school:

- Configure MongoDB Atlas network access and a least-privilege database user.
- Configure all required Netlify environment variables.
- Set `DEMO_MODE=false`.
- Use a strong `SESSION_SECRET` and `CRON_SECRET`.
- Verify the Resend sender domain and test reset, verification, invitation, and notification emails.
- Set `NEXT_PUBLIC_APP_URL` to the final HTTPS URL.
- Confirm scheduled digest and cleanup executions.
- Review [PRODUCTION_READINESS.md](./PRODUCTION_READINESS.md), including its remaining release gates.
- Establish a school data-retention, privacy, backup, and account-recovery policy.

## Repository layout

```text
src/
  app/                 Next.js pages and API route handlers
  components/          Shared UI, editor, loading, modal, and branding components
  lib/                 Authentication, database, email, notifications, and sanitization
netlify/functions/     Scheduled digest and cleanup handlers
ARCHITECTURE.md        Architecture decisions and operational notes
PRODUCTION_READINESS.md Open release gates and security follow-up
.env.example           Environment variable template
netlify.toml           Netlify build and schedule configuration
LICENSE                GNU Affero General Public License v3.0
```

## License

Copyright (C) 2026 Reuben Miller

Staffroom is licensed under the [GNU Affero General Public License v3.0](./LICENSE), version 3 only (AGPL-3.0-only).

The repository's source code is available at [github.com/reubenleemiller/bentley-beat-2.0](https://github.com/reubenleemiller/bentley-beat-2.0). See the license for the terms governing network use, modification, and redistribution.

### Editor attachments and Google Drive

The rich text editor's image and file buttons open an attachment dialog. Files can also be dropped directly onto the editor. JPG, PNG, WebP, PDF and Word files up to 15 MB can be attached.

#### Set up Google Drive

You need a Google account and access to [Google Cloud Console](https://console.cloud.google.com/). Google Cloud organizes settings into projects. Staffroom needs one project for the Drive integration.

1. Open Cloud Console and sign in with the account that will manage the project.
2. Click the project selector at the top of the page, then **New Project**. Enter a name such as **Staffroom Drive**, click **Create**, and wait for creation to finish. Select the new project in the project selector.
3. Open the navigation menu and choose **APIs & Services**, then **Library**. Search for **Google Drive API**, open its page, and click **Enable**. Repeat for **Google Picker API**. If the button says **Manage**, the API is already enabled.
4. Open the project dashboard and find the **Project number** in the project information. Copy the number. Staffroom uses the numeric project number for `NEXT_PUBLIC_GOOGLE_PROJECT_NUMBER`.
5. Have the project administrator create the web application client ID and browser API key for this project. Google describes the credential setup in its [Google Picker web app guide](https://developers.google.com/workspace/drive/picker/guides/web-picker). You will need the client ID and API key values for the next step.
6. Open the Staffroom folder in your editor. Create `.env.local` by copying `.env.example` if you have not already done so. Add the three values below, replacing the example text with the values from your project.

   ```dotenv
   NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-web-client-id
   NEXT_PUBLIC_GOOGLE_API_KEY=your-browser-api-key
   NEXT_PUBLIC_GOOGLE_PROJECT_NUMBER=your-numeric-project-number
   ```

7. Save the file. Stop the development server with Ctrl+C and start it again with `npm run dev`. For a deployed site, set the same variables in the hosting provider's build environment and rebuild the site.
8. Open Staffroom, open a text editor, and click the file button. Choose **Upload from Google Drive**, select a Google account when prompted, and pick a file. Review the selected file and click **Insert**.

If the Drive button says **Not configured for this site**, check that all three values are present in the environment used to build the app, then restart or rebuild. If Google reports a configuration error, ask the project administrator to check the web client and browser key against Google's setup guide and the address where Staffroom is running.

Selected supported files are copied into Staffroom attachments. Google Docs, Sheets and Slides are exported as PDF when possible. Files that exceed the limit or cannot be copied are inserted as Drive links; recipients need permission to open the original in Google Drive. The editor does not change sharing permissions.

### Public privacy information

The public app overview is at `/about.html`, the privacy policy at `/privacy-policy.html` and the terms at `/terms-and-conditions.html`. The shorter `/privacy-policy` URL redirects to the policy page. Set `PRIVACY_CONTACT_EMAIL` in the server environment to publish the school or operator's actual privacy contact. Without it, the policy directs staff to their school administrator. Confirm the contact and policy statements with the school before publishing.
