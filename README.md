# Birthday Tribute

A small full-stack app for collecting birthday wishes. Friends and family can write a message, **record a video or voice note in the browser**, or upload a clip from their phone. The family reviews everything in an admin dashboard. Approved messages appear on a tribute wall, and a script stitches them into **one finished tribute video**.

I built it for my dad's 80th birthday. Everything personal is set through environment variables, so it works for any celebration.

<p>
  <img src="docs/screenshots/home.png" width="62%" alt="Message form">
  <img src="docs/screenshots/home-mobile.png" width="22%" alt="Message form on a phone">
</p>
<img src="docs/screenshots/tribute.png" width="85%" alt="Tribute wall">

## Features

- **Record in the browser** with `MediaRecorder` (WebM on Chrome/Edge/Firefox, MP4 on Safari/iOS). Includes a countdown, a timer with an auto-stop limit, and a preview before sending.
- **Large uploads go straight to object storage** through presigned URLs, so the web server never handles video bytes. The browser shows a progress bar and can retry if the connection drops.
- **Moderation dashboard**: approve or reject messages, set the display order, add private notes, delete messages, and export a CSV of guest emails for thank-you notes.
- **Help requests**: a "Having trouble?" page lets guests report problems (with their device/browser attached). Reports land in their own admin tab to resolve or delete; nothing is emailed.
- **Home page photo**: upload, replace or remove the honoree's photo from the admin page. The browser shrinks it before a direct-to-storage upload, so no redeploy is needed.
- **Tribute wall** shows approved messages in a masonry layout. It respects each guest's consent setting and can be locked with a share key until the big day.
- **Tribute video compiler** (`npm run compile-video`): uses FFmpeg to build title cards, a blurred background fill for portrait phone videos, lower-third name captions, waveform visuals for voice notes, text cards for written messages, and loudness normalization. The output is a single MP4.
- **Accessible by design** for older guests: 18px base text, large touch targets, high contrast, plain-language errors, and screen-reader labels and live regions.
- **Privacy**: emails are never shown publicly, there's `noindex` everywhere, a honeypot and rate limiting on submissions, and a signed httpOnly admin session.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | **Next.js 16** (App Router, React 19, Server Components, Route Handlers, Partial Prerendering) |
| Language | **TypeScript** end to end, **Zod** validation shared by client and server |
| Styling | **Tailwind CSS v4** |
| Database | **PostgreSQL** ([Neon](https://neon.tech) serverless) through **Drizzle ORM** with versioned SQL migrations |
| Media storage | **Cloudflare R2** (S3-compatible, free egress) through the AWS SDK v3, with presigned PUT/GET |
| Auth | `jose` signed JWT in an httpOnly cookie, with a constant-time password check |
| Video | **FFmpeg** compile pipeline (Node script) |
| Hosting | **Vercel** (also ships a standalone **Docker** image for self-hosting) |
| Quality | ESLint, `tsc`, **Vitest**, GitHub Actions CI |

## How it works

```mermaid
flowchart LR
  Guest["Guest browser"] -- "1 POST /api/messages (metadata)" --> App["Next.js on Vercel"]
  App -- "insert row (upload pending)" --> DB[("Postgres / Neon")]
  App -- "2 presigned PUT URL" --> Guest
  Guest -- "3 PUT video/audio (direct, with progress)" --> R2[("Cloudflare R2")]
  Guest -- "4 POST /api/messages/:id/complete" --> App
  App -- "HEAD object: verify size" --> R2
  Admin["Admin dashboard"] -- "approve / order" --> App
  Wall["Tribute page"] -- "presigned GET (6h)" --> R2
  Script["compile-video.mjs + FFmpeg"] -- "GET /api/admin/export" --> App
  Script -- "download clips" --> R2
```

Why direct-to-storage uploads? Serverless functions cap request bodies (4.5MB on Vercel), and a 3-minute phone video is 50–100MB. With a presigned URL the browser sends the file straight to R2, and the server only signs the request and then checks the result (it never trusts the client's reported size).

## Running locally

Requirements: Node 24+, Docker.

```bash
cp .env.example .env.local        # defaults work for local dev
docker compose up -d              # Postgres + SeaweedFS (S3-compatible stand-in for R2)
npm install
npm run storage:setup             # create the bucket and its CORS rules
npm run db:migrate                # apply SQL migrations
npm run dev                       # http://localhost:3000
```

- Message form: `/`
- Tribute wall: `/tribute` (add `?key=...` if `TRIBUTE_KEY` is set)
- Admin: `/admin` (password is `ADMIN_PASSWORD`)

### Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` / `typecheck` / `test` | Quality checks (all run in CI) |
| `npm run db:generate` | Generate a SQL migration after changing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run storage:setup` | Create the bucket and set CORS (`CORS_ORIGINS` env, comma-separated) |
| `npm run compile-video` | Build the tribute MP4 from approved messages (needs `ffmpeg` on PATH) |

## Configuration

See [`.env.example`](.env.example). The main settings:

| Variable | Purpose |
| --- | --- |
| `HONOREE_NAME`, `EVENT_TITLE`, `EVENT_DATE`, `SUBMIT_BY` | Wording on the site |
| `SUBMISSIONS_OPEN` | Set to `false` to close the form (no redeploy needed) |
| `MAX_UPLOAD_MB`, `MAX_RECORD_SECONDS` | Clip limits |
| `ADMIN_PASSWORD`, `SESSION_SECRET` | Admin access |
| `TRIBUTE_KEY` | Optional share key that locks the tribute page |
| `DATABASE_URL` | Postgres connection string |
| `S3_*` | Bucket endpoint and credentials (R2 or any S3-compatible store) |

## Deployment

See **[docs/DEPLOY.md](docs/DEPLOY.md)**. It covers Neon, Cloudflare R2, Vercel and a custom subdomain, and the expected cost is **$0/month** for a family-sized event.

## Project structure

```
src/
  app/
    page.tsx                         message form (landing page)
    thanks/  tribute/  help/         thank-you page, tribute wall, "Having trouble?" form
    photo/                           redirect to the current home page photo
    admin/                           login + moderation dashboard
    api/messages/                    POST create, POST :id/complete
    api/help/                        POST a help request
    api/admin/                       login, logout, messages/:id, help/:id, photo, export (JSON/CSV)
  components/                        MessageForm, Recorder, AdminDashboard, HelpForm, HelpRequestsPanel, SitePhotoPanel
  db/schema.ts                       Drizzle schema (messages, help_requests, site_settings)
  lib/                               auth, storage (S3/R2), validation (Zod), rate limit, config
drizzle/                             generated SQL migrations
scripts/
  setup-storage.mjs                  bucket + CORS
  compile-video.mjs                  FFmpeg tribute video builder
```

## Possible next steps

- Transcode uploads in the background (HEIC/HEVC iPhone `.mov` files don't play in every desktop browser on the tribute page; the compiled video is unaffected)
- Email guests when the tribute goes live (Resend)
- Playwright end-to-end test of the record → upload → approve flow
