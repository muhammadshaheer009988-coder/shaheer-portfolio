# Muhammad Shaheer — Immersive 3D Developer Portfolio (V3.1 · Atlas)

A premium portfolio for **Muhammad Shaheer**, Full Stack Web Developer.
V3.1 keeps the “Atlas” identity — copper, jade and bone on warm graphite — and extends
the spatial layer beyond the hero: an interactive capability index for services, a 3D
workflow rail, clickable skill nodes, cinematic case-study cards and a chapter rail for
section orientation. Backed by a real zero-dependency Node.js backend, SQLite database,
secure private admin console, project-brief intake and contact inbox.

No framework, no build step, no npm dependencies.

---

## 1. Quick start

Requirements: **Node.js 22.5 or newer** (uses the built-in `node:sqlite`).

```bash
cd D:\shaheer\server
copy .env.example .env
notepad .env          # set ADMIN_EMAIL and (optionally) ADMIN_PASSWORD
node index.js
```

Then open:

| URL | Purpose |
| --- | --- |
| http://localhost:3000/ | Public portfolio |
| http://localhost:3000/admin | Private admin console (no public sign-up) |
| http://localhost:3000/api/health | Health check for uptime monitors |

On the first start the server creates the admin account and seeds the database from
`assets/js/config.js`. If `ADMIN_PASSWORD` is empty, a strong one-time password is printed
in the console — sign in and change it immediately in **Admin → Security**.

> Static preview only (no forms, no admin): open `index.html` through any static server.
> The site falls back to local config data and honest “backend not connected” messages.

---

## 2. Project structure

```
shaheer/
├── index.html                  # Public single-page portfolio
├── 404.html
├── robots.txt / sitemap.xml
├── nft-marketplace.html        # Older page — preserved, untouched
├── assets/
│   ├── css/styles.css          # Atlas design system base (dark + light tokens)
│   ├── css/sections.css        # Section layouts (services, architecture, skills)
│   ├── css/forms.css           # Brief wizard, contact, project/cert modals
│   ├── js/config.js            # Seed content + fallback config
│   ├── js/main.js              # Rendering, skill explorer, brief form, contact
│   ├── js/hero3d.js            # Three.js Atlas core hero scene
│   ├── js/skills3d.js          # Lazy 3D lattice — clickable category nodes
│   ├── js/arch3d.js            # Lazy exploded system layers in #architecture
│   ├── js/services3d.js        # Capability cube driving the services index
│   ├── js/process3d.js         # Workflow rail synced to the active timeline step
│   ├── img/                    # Favicon, hero-v3 image, your photos
│   └── vendor/three/           # Vendored Three.js (offline-safe)
└── server/
    ├── index.js                # Entry point (banner, listen, graceful shutdown)
    ├── app.js                  # HTTP router, APIs, auth, static + admin serving
    ├── db.js                   # SQLite schema, migrations, seed, content reader
    ├── security.js             # scrypt hashing, sessions, TOTP, validation, CSP
    ├── media.js                # Validated image/PDF uploads (magic bytes, 6 MB)
    ├── mail.js                 # Optional Resend email notifications
    ├── admin/                  # Admin SPA (index.html, admin.css, admin.js)
    ├── test/api.test.js        # 78-check automated API suite (separate DB)
    ├── uploads/                # Uploaded media (persist this folder)
    ├── data/                   # SQLite database (persist this folder)
    └── .env.example
```

---

## 3. How content works

All public content comes from the SQLite database and is managed in `/admin`:

| Admin section | Controls |
| --- | --- |
| Overview | Live database counts (no invented statistics) |
| Inquiries | Every project brief, statuses + private notes + search/pagination |
| Messages | Contact form inbox |
| Profile | Name, title, bio, location, photo, CV |
| Skills | ~200-item taxonomy, 10 categories, publish / learning flags, no percentages |
| Services | 20 services with features and technology stacks |
| Projects | Showcase cards, screenshots, case studies, live/GitHub links |
| Certificates | Gallery, images/PDFs, verification links |
| Experience & Education | Credentials with per-entry visibility |
| Website Appearance | Hero copy, socials, availability, maintenance mode |
| Theme Settings | Default theme (dark/light) served to every visitor |
| SEO Settings | Title, description, keywords, share image |
| Media Library | Uploaded files with type/size totals (served from `/uploads/`) |
| Security | Password, TOTP two-factor, session revocation |
| Sessions | Active admin sessions with device, IP and last-seen time |
| Audit log | Every admin action with actor, IP and timestamp |
| Backup Information | Database size, WAL state, uploads total, backup commands |

`assets/js/config.js` remains the **seed source**: on a brand-new database it fills the
initial skills, services, profile and settings. After that, the database is the source of
truth. Empty sections (projects, certificates, credentials) are hidden on the public site —
never filled with invented content.

### Public forms

- **Project brief** — 19-field multi-step form with validation, honeypot, consent, and
  real submission to `POST /api/inquiries`. A success screen appears **only** after the
  backend stores the brief, and shows the stored reference (e.g. `MS-…`).
- **Contact** — `POST /api/contact`, same honesty rules (reference `MSG-…`).

---

## 4. Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `HOST` | `0.0.0.0` | Bind address |
| `APP_ORIGIN` | `http://localhost:PORT` | Origin checks, canonical URL, secure cookies |
| `NODE_ENV` | `development` | Set `production` on the server |
| `SECURE_COOKIE` | auto | Forced on when `APP_ORIGIN` is https |
| `TRUST_PROXY` | off | Set `1` behind Nginx/Caddy so client IPs + HTTPS are detected |
| `SESSION_HOURS` | `12` | Admin session lifetime (1–72) |
| `DB_PATH` | `server/data/portfolio.db` | SQLite file |
| `ADMIN_EMAIL` | — | First admin account only (no public registration) |
| `ADMIN_PASSWORD` | generated | First admin password; never hard-coded |
| `RESEND_API_KEY` | — | Optional email notifications |
| `NOTIFY_EMAIL` | — | Where notifications are sent |
| `NOTIFY_FROM` | Resend sandbox | Verified sender |
| `FORM_ACCESS_KEY` | — | Optional extra key for contact submissions |

Copy `.env.example` to `.env`; never commit the real `.env`.

---

## 5. Security model

- Passwords hashed with `scrypt` + per-user salt; never stored in frontend code.
- Server-side sessions: random token, only its SHA-256 hash is stored; cookie is
  `HttpOnly`, `SameSite=Strict`, `Secure` in HTTPS.
- CSRF token required on every state-changing admin request; Origin checks on all APIs.
- Rate limits: login (IP + email), project brief, contact form, media uploads.
- Optional TOTP two-factor (RFC 6238) with authenticator-app QR/secret.
- Security headers incl. CSP (inline JSON-LD is hash-whitelisted), HSTS in production,
  `X-Frame-Options: DENY`, `nosniff`, referrer + permissions policies.
- Uploads validated by MIME allow-list **and magic bytes**, 6 MB cap, random filenames.
- Private paths (`server/`, `data/`, dotfiles, `.env`) and traversal (`..`) are blocked.
- Full audit log; failed logins are recorded. No public admin registration exists.

---

## 6. Testing

```bash
cd D:\shaheer\server
npm test
```

The suite runs against a throwaway database (`server/data/test-api.db`) and a synthetic
admin account — it never touches real data. Current result: **78/78 checks pass**, covering
auth, CSRF, rate limits, inquiries/messages, CRUD, settings, theme default, media validation,
media library, sessions list, backup info, MFA lifecycle, password change, session
revocation, static-path protection and security headers.

Manual browser verification (headless Edge over CDP + in-app browser, synthetic data only):
dark and light themes at 1440px and 390px, hero + architecture + skills + services +
workflow 3D scenes without console errors, capability-cube hover/click syncing the
services deck, skill-node click switching categories, chapter-rail tracking, project-card
tilt and modal scroll progress (tested against an isolated copy of the database with
synthetic projects — the real database was not modified), all five brief steps and their
validation (no test submission stored), admin login page and all admin routes incl.
Appearance / Theme / SEO / Media / Sessions / Backup.

---

## 7. Deployment (Node hosting required for forms + admin)

The backend needs a host that runs a Node process with a persistent disk
(e.g. a VPS, Railway, Render, Fly.io, or a cPanel/Cloud node app). Static-only hosts
(Vercel static, GitHub Pages) cannot store briefs — use them only for the static fallback.

1. **Upload the project** (keep `assets/`, `index.html`, `404.html`, `server/`).
2. **Install Node 22.5+** and create `.env`:

   ```bash
   cd /var/www/shaheer/server
   cp .env.example .env
   nano .env
   ```

   Production values:

   ```env
   PORT=3000
   APP_ORIGIN=https://your-domain.com
   NODE_ENV=production
   TRUST_PROXY=1
   ADMIN_EMAIL=you@example.com
   ADMIN_PASSWORD=YourStrongPassword123
   ```

3. **Start** (any process manager works):

   ```bash
   node index.js
   # or
   npx pm2 start index.js --name shaheer
   npx pm2 save
   ```

4. **Reverse proxy** (Nginx example):

   ```nginx
   server {
     listen 443 ssl http2;
     server_name your-domain.com;
     # ssl_certificate ...;

     location / {
       proxy_pass http://127.0.0.1:3000;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
     }
   }
   ```

5. **HTTPS** with Certbot/Let’s Encrypt, then set `TRUST_PROXY=1` and restart.
6. **Back up daily**: `server/data/` (SQLite + WAL) and `server/uploads/`.
   Example cron:

   ```bash
   tar -czf /backups/shaheer-$(date +%F).tgz /var/www/shaheer/server/data /var/www/shaheer/server/uploads
   ```
7. Update `assets/js/config.js` → `site.url`, canonical/OG URLs, `robots.txt`, `sitemap.xml`
   with the final domain, then submit the sitemap in Google Search Console.

Optional email notifications: create a Resend account, verify a sender, set
`RESEND_API_KEY`, `NOTIFY_EMAIL`, `NOTIFY_FROM`. Failures never block a submission.

---

## 8. Admin operations

```bash
# Forgot the admin password? Generates a new one-time password and signs out all sessions.
cd D:\shaheer\server
npm run reset-admin

# Development mode (auto-restart on file changes)
npm run dev
```

There is deliberately **no** public registration page and no password stored in the browser.

---

## 9. Built-in features (V3.1 · Atlas)

| Area | Included |
| --- | --- |
| Design | Atlas palette (copper / jade / bone on warm graphite), editorial serif accents, mono micro-labels, dedicated light theme |
| Hero | Three.js bronze core, segmented calibration ring, orbit rings, satellites, dust field, pointer tilt, scroll dolly, reduced-motion static frame |
| Architecture | Exploded 3D system layers with auto-cycling captions synced to the `#architecture` list; hover, focus and click take control |
| Skills | Category lattice in 3D with raycast hover labels and clickable nodes that switch the explorer, 10 categories, ~200 skills, search + chips, no percentages |
| Services | Sticky capability cube (6 faces) + cluster index; hovering/clicking a face focuses its cluster, editorial cluster headings, tilt/spotlight cards, “Request This Service” prefill |
| Workflow | 10-step timeline with a 3D rail whose pulse follows the active step while scrolling |
| Navigation | Fixed chapter rail on desktop showing section progress (labels on hover), section entry lines, scroll-revealed blocks |
| Brief | Multi-step planner (5 screens, 19 fields), validation, consent, honeypot, real backend + stored reference |
| Projects | Filter/search/sort, cinematic tilt + shine cards, featured badges, case-study modal with scroll progress and scanline media treatment, Live/GitHub |
| Certificates | Gallery + modal + verification links (hidden while empty) |
| Admin | Private SPA with 17 modules: Overview, Inquiries, Messages, Profile, Skills, Services, Projects, Certificates, Experience, Education, Media Library, Appearance, Theme, SEO, Security, Sessions, Audit, Backup — all backed by real endpoints |
| Performance | Local Three.js, lazy module scenes, reduced-motion + no-WebGL fallbacks |
| A11y | Skip link, focus states, ARIA tabs/dialogs, keyboard support, reduced motion |
| SEO | Meta, Open Graph, Twitter, canonical, JSON-LD (CSP-safe hash), sitemap, robots |

The site is **not publicly deployed**; it runs locally (`http://localhost:3000`). Deployment
steps below are documentation, not a claim that hosting already exists.

---

## 10. Still needed from you

1. Email address and phone (Settings → Contact).
2. Photo (Profile) and CV PDF upload.
3. GitHub / LinkedIn / X / WhatsApp links.
4. Real projects: screenshots, stack, features, live + GitHub links, case studies.
5. Real certificates with verification links (only if genuine).
6. Experience / education entries (only if real).
7. Final domain → `APP_ORIGIN`, `config.js` `site.url`, SEO files.
8. Hosting choice for the Node backend (VPS/Railway/Render) + HTTPS.

---

## 11. Notes

- The older **NFT Marketplace** page and all existing images remain untouched.
- V2 is preserved as a recoverable backup at `D:\shaheer-backup-v2-20261202`.
- V3 (pre-V3.1) is preserved as a recoverable backup at `D:\shaheer-backup-v3-20261202`.
- Nothing was deleted from the previous portfolio; the design was upgraded in place.
- No fake percentages, fake statistics, fake projects or fake submissions exist anywhere.
- Skills without an `enabled` flag stay private; the admin publishes only what is true.
