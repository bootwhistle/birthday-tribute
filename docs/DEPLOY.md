# Deploying

Target: **https://birthday.bootwhistle.com** on Vercel, with Neon Postgres and Cloudflare R2.
Expect about 1–2 hours the first time. All three services have free tiers that cover a family event.

> The order matters a little. Storage and database come first, so you have the values the Vercel env vars need.

## 0. Push the code to GitHub

```bash
gh repo create birthday-tribute --public --source . --push   # or create the repo on github.com and push
```

## 1. Cloudflare R2 (video and audio files)

1. Create a free account at [dash.cloudflare.com](https://dash.cloudflare.com). You do **not** need to move your domain to Cloudflare.
2. **R2 Object Storage → Enable.** Cloudflare asks for a card, but the first 10 GB-month of storage and all egress are free.
3. **Create bucket** → name `tribute-media`, location *Automatic*.
4. Open the bucket → **Settings → CORS policy → Edit** and paste:

   ```json
   [
     {
       "AllowedOrigins": ["https://birthday.bootwhistle.com", "http://localhost:3000"],
       "AllowedMethods": ["PUT", "GET", "HEAD"],
       "AllowedHeaders": ["content-type"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

   Add your `*.vercel.app` URL too if you want to test before the custom domain is set up.
5. **R2 → Manage API tokens → Create API token**: permission *Object Read & Write*, limited to the `tribute-media` bucket. Copy these:
   - Access Key ID → `S3_ACCESS_KEY_ID`
   - Secret Access Key → `S3_SECRET_ACCESS_KEY`
   - The S3 endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` → `S3_ENDPOINT`

## 2. Neon (Postgres)

1. Sign up at [neon.tech](https://neon.tech) and create a project named `birthday-tribute`. Pick the region **AWS US East (N. Virginia)**, which is next to Vercel's default function region.
2. Copy the **pooled** connection string (the host contains `-pooler`). It ends with `?sslmode=require`.
3. Create the tables from your machine:

   ```bash
   # PowerShell
   $env:DATABASE_URL="postgres://...-pooler.../neondb?sslmode=require"; npm run db:migrate
   ```

## 3. Vercel (the app)

1. Sign in at [vercel.com](https://vercel.com) with GitHub. **Add New → Project →** import `birthday-tribute`. The Next.js defaults are correct.
2. Before the first deploy, add these **Environment Variables**:

   | Name | Value |
   | --- | --- |
   | `HONOREE_NAME` | Dad's first name, or "Dad" |
   | `EVENT_TITLE` | e.g. `Bob's 80th Birthday` |
   | `EVENT_DATE` | `2026-12-31` |
   | `SUBMIT_BY` | `December 20` |
   | `ADMIN_PASSWORD` | a strong password |
   | `SESSION_SECRET` | output of `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
   | `TRIBUTE_KEY` | a short random word, so the wall stays a surprise |
   | `DATABASE_URL` | Neon pooled connection string |
   | `S3_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
   | `S3_REGION` | `auto` |
   | `S3_BUCKET` | `tribute-media` |
   | `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | from R2 |
   | `S3_FORCE_PATH_STYLE` | `false` |

3. **Deploy.** Open the `*.vercel.app` URL and send one test message with a short video.

## 4. Custom domain

First find out **where the DNS is hosted**. That isn't always where you bought the domain:

```bash
nslookup -type=NS bootwhistle.com
```

bootwhistle.com uses `*.ns.cloudflare.com` nameservers, so the record goes in **Cloudflare**, even though Squarespace is the registrar. Records added in Squarespace's DNS panel are ignored.

1. Vercel → Project → **Settings → Domains → Add** `birthday.bootwhistle.com`. Vercel shows a **CNAME** record to create.
2. Cloudflare → **bootwhistle.com → DNS → Records → Add record**:
   - Type `CNAME`, Name `birthday`, Target: the value Vercel showed
   - **Proxy status: DNS only (grey cloud).** Vercel issues its own HTTPS certificate, and the orange proxy gets in the way.
3. Wait for Vercel to show *Valid configuration* (usually a few minutes with Cloudflare). Vercel issues the HTTPS certificate automatically.

This leaves `www.bootwhistle.com` free for a future portfolio site.

## 5. Go-live checks

- [ ] Record a video on an **iPhone (Safari)** and an **Android (Chrome)**. Upload a file from each.
- [ ] Record a voice message on a laptop.
- [ ] Approve them at `/admin`. Check that `/tribute?key=...` plays each one.
- [ ] Check that `/tribute` without the key shows the "still a surprise" page.
- [ ] Wrong admin password shows an error. Logging out works.

## Running the compile script against production

```powershell
winget install Gyan.FFmpeg          # once, then open a new terminal
$env:SITE_URL="https://birthday.bootwhistle.com"; $env:ADMIN_PASSWORD="..."; npm run compile-video
```

The script saves `scripts/out/tribute-<date>.mp4`. To change the order, edit the **Order** numbers on the Approved tab and run it again.

## Closing submissions

Set `SUBMISSIONS_OPEN=false` in Vercel and redeploy (Deployments → ⋯ → Redeploy).

## Backups

R2 has no automatic backups. After submissions close, keep a copy of everything: run the compile script with `--keep` (it saves every original clip in `scripts/work/`), or use `rclone copy r2:tribute-media ./backup`.

## Alternative: self-hosting with Docker

`Dockerfile` builds a standalone image, and `docker compose --profile app up` runs it next to the local database. To run it behind a Cloudflare Tunnel on a home server, keep R2 for media. Uploads go straight from the browser to R2, so the tunnel's 100MB request limit never applies.

Note: `docker run --env-file` keeps quotes literally, so write `TRIBUTE_KEY=` rather than `TRIBUTE_KEY=""` in an env file meant for `docker run`.
