# Our Memories

A private, production-ready **two-user** photo and video cloud library built with **Next.js App Router**, **TypeScript**, **Tailwind CSS v4**, **Motion**, **PostgreSQL**, and **Google Drive API v3**.

- **Strictly two authorized accounts** — no public signup route exists; enforced at the PostgreSQL layer via the `enforce_max_two_users` trigger.
- **Zero public Drive access** — all files live in a private `OUR_MEMORIES_STORAGE` folder in a **dedicated** Google account. All previews, video streams, thumbnails, and downloads are proxied through authenticated server-side API routes.
- **Vercel-safe resumable uploads** — files upload in **3 MiB** chunks (`12 × 256 KiB`) through authenticated endpoints so large videos bypass Vercel's 4.5 MB request body limit without ever exposing Google OAuth tokens or resumable URIs.
- **Zero-buffer video streaming** — HTTP `Range` requests stream directly from Google Drive API v3 (`206 Partial Content`) with playback seeking.
- **Safe deletion** — deleting media moves the corresponding file to **Google Drive Trash** (recoverable for 30 days). An item that is already in Trash can be erased for good after an explicit confirmation. Deleting an album never deletes its media.

---

## Repository Structure

```
src/
  app/
    (app)/                    # Session-gated application pages
      dashboard/              # Hero memory, on this day, recent, albums, activity, storage
      gallery/                # Photos: masonry/grid/compact, search, filters, multi-select
      videos/                 # Video library, Range-streamed player
      favorites/              # The signed-in user's favorites
      albums/ & albums/[id]/  # Create, rename, cover picker, add/remove, safe delete
      timeline/               # "Our Story": year/month/day + special dates
      upload/                 # Multi-file drag-and-drop resumable upload manager
      trash/                  # Restore or permanently delete
      settings/               # Name, theme, sessions, password, Google Drive & quota
    api/
      auth/                   # login, logout, me, password, sessions/[id] (rate-limited, CSRF)
      drive/                  # status, oauth/start, oauth/callback, disconnect
      uploads/                # init, [uploadId]/chunk, status, thumbnail, cancel
      media/                  # list, [id] (GET/PATCH/DELETE Trash), stream, download, thumbnail, favorite
      trash/                  # list, [id] DELETE (permanent, only from Trash)
      albums/                 # CRUD + [id]/media add/remove
      special-dates/          # Timeline milestones CRUD
      dashboard/              # Summary metrics
      health/                 # Minimal service health check
    login/                    # Private sign-in page
    page.tsx                  # Full-screen cinematic landing page
  components/                 # Lightbox, AppShell, Upload Manager, Dashboard, etc.
  db/
    schema.ts                 # Drizzle ORM PostgreSQL schema
    migrations/0001_init.sql  # SQL schema + max-2-users trigger + indexes
    migrate.ts                # Idempotent migration runner
    index.ts                  # Pooled pg connection singleton
  lib/
    auth.ts                   # bcryptjs, SHA-256 session tokens, DB rate limiting
    crypto.ts                 # AES-256-GCM encryption & HMAC state signing
    csrf.ts                   # Same-origin Origin/Referer/Sec-Fetch-Site checks
    drive.ts                  # Google Drive API v3 client, retry, resumable, Trash
    validation.ts             # MIME allowlist, magic-byte sniffing, UUID/filename checks
    media-client.ts           # Client EXIF parser, Canvas thumbnails, XHR chunk uploader
    logger.ts                 # Structured JSON logger with secret redaction
    media-bus.ts              # Keeps every open list in step after an edit
    prefs.ts                  # Theme, layout, sort and time zone cookies
    upload-file.ts            # Client checks, chunked upload, resume
scripts/
  provision-users.ts          # CLI to create/update the two authorized accounts
  drive-bootstrap.ts          # Optional CLI bootstrap from GOOGLE_REFRESH_TOKEN
tests/
  security-and-validation.test.ts
  library.test.ts
```

---

## 1. Local Setup

### Prerequisites
- Node.js 20+
- PostgreSQL 15+ (local Docker Compose included, or a managed Neon / Railway / Render Postgres DB)
- A **dedicated** Google account (not your primary personal Google account)

### Install & Configure

```bash
npm install
cp .env.example .env.local
```

Generate two strong 32-byte hex keys:

```bash
openssl rand -hex 32   # paste into TOKEN_ENCRYPTION_KEY
openssl rand -hex 32   # paste into SESSION_SECRET
```

### Start PostgreSQL & Migrate

```bash
docker compose up -d postgres   # or set DATABASE_URL to your managed Postgres
npm run db:migrate
```

### Provision the Two Authorized Accounts

Fill `OWNER_USER1_*` and `OWNER_USER2_*` in `.env.local` (strong passwords: 10+ chars, upper/lower/number), then run:

```bash
npm run provision-users
```

Remove the plain-text `OWNER_USER*_PASSWORD` entries from `.env.local` afterward if desired.

### Run Locally

```bash
npm run dev
```

Open `http://localhost:3000`.

---

## 2. Google Cloud OAuth Setup

1. Sign in to [Google Cloud Console](https://console.cloud.google.com/) using the **dedicated** Google account.
2. Create a new project (e.g., `our-memories-cloud`) and enable **Google Drive API**.
3. Configure **OAuth consent screen** (External):
   - Add scopes: `https://www.googleapis.com/auth/drive.file`, `openid`, `email`.
   - Add the dedicated Google account as a Test User.
   - **Important**: Publish status to **In Production** after testing — Google expires refresh tokens after **7 days** when left in *Testing* mode.
4. Create an **OAuth 2.0 Client ID** (Web application):
   - Authorized redirect URIs:
     - `http://localhost:3000/api/drive/oauth/callback`
     - `https://<your-vercel-domain>/api/drive/oauth/callback`
5. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env.local` and Vercel.
6. Sign into **Our Memories**, open **Settings → Google Drive Storage**, and click **Connect Google Drive** with the dedicated account.
   - The app automatically creates `OUR_MEMORIES_STORAGE/{Photos,Videos,Albums,Thumbnails}` and stores the AES-256-GCM encrypted refresh token in PostgreSQL.

---

## 3. Vercel Deployment

1. Push the repository to a **private** GitHub repository (confirm `.env.local` is ignored).
2. Import the repository into Vercel.
3. Attach a managed PostgreSQL database (e.g., Neon via Vercel Marketplace) or supply `DATABASE_URL` with `DATABASE_SSL=true`.
4. Add all required environment variables from `.env.example` (never expose any secrets with `NEXT_PUBLIC_`).
   - Set `APP_URL=https://<your-production-domain>`
   - Set `GOOGLE_REDIRECT_URI=https://<your-production-domain>/api/drive/oauth/callback`
5. Run migrations and provision the two accounts against the production `DATABASE_URL`:
   ```bash
   DATABASE_URL="postgresql://..." DATABASE_SSL=true npm run db:migrate
   DATABASE_URL="postgresql://..." DATABASE_SSL=true npm run provision-users
   ```
6. Add `https://<your-production-domain>/api/drive/oauth/callback` in Google Cloud Console, deploy, sign in, and connect Google Drive in **Settings**.

---

## 4. Verification & Test Matrix

Run automated unit and static security tests locally:

```bash
npm run test
npm run typecheck
npm run lint
npm run build
```

Live end-to-end checklist (execute against your real PostgreSQL DB + dedicated Google Drive account):

| Scenario | Description |
|---|---|
| Test 1 | User 1 logs in and uploads 20 images → verify all 20 appear inside `OUR_MEMORIES_STORAGE/Photos/`. |
| Test 2 | User 1 deletes 2 images → verify both move to Google Drive Trash (not permanently deleted), and that **Delete forever** in `/trash` then erases one after confirmation. |
| Test 3 | User 2 logs in → verify User 2 sees the remaining 18 shared images. |
| Test 4 | User 2 uploads 5 videos → verify all 5 save inside `OUR_MEMORIES_STORAGE/Videos/`. |
| Test 5 | User 1 plays and seeks through those videos in `/videos`. |
| Test 6 | User 1 deletes 1 video → verify it moves to Google Drive Trash. |
| Test 7 | Unauthenticated third party calls `/api/media`, `/api/albums`, `/api/drive/status` → verify HTTP `401`. |
| Test 8 | Logged-out browser requests `/api/media/<uuid>/stream` or `/download` → verify HTTP `401`. |
| Test 9 | Authenticated user sends `DELETE /api/media/1FakeDriveId` or nonexistent UUID → verify HTTP `400` / `404`. |
| Test 10 | Interrupt a multi-chunk video upload (toggle network offline mid-upload) → click **Try again** and verify resumption from committed byte offset via `/api/uploads/[uploadId]/status`. |
