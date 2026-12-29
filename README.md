# Artist Platform

One platform for many artists. Each artist gets a dashboard to manage their artworks, prices, sales,
website content, inquiries and payments, and a themed public website on their own domain. Seifu Arts
(the site this repository started as) is the first artist on it.

- **Dashboard** (`apps/dashboard`): artworks with Draft / Published / Sold, images, pricing and
  discounts, sold work, shop orders, inquiries, website editor (theme, branding, page content),
  profile, payments, AI assistant, goals and journal, overview.
- **Artist websites** (`apps/web`): one bundle serves every artist. The visitor's host picks the
  artist, the artist's theme key picks the look. Themes: `atelier` (Seifu's original design) and
  `minimal`. Changes in the dashboard show up within about 30 seconds, without a redeploy.
- **API** (`apps/api`): Node + TypeScript, Fastify, PostgreSQL (Kysely), MinIO/S3 for images,
  pg-boss for background jobs, Chapa for payments, Claude for the AI assistant.
- **Contracts** (`packages/contracts`): Zod schemas and DTO types shared by all three apps.

## How it is built

The API follows clean architecture per module (`identity`, `tenancy`, `media`, `catalog`, `site`,
`commerce`, `inquiries`, `analytics`, `ai`), each with `domain` / `application` / `infrastructure` /
`presentation` layers. Use cases depend on ports (interfaces); `src/container.ts` is the one place
that picks adapters. Tests swap in memory storage, an inline job queue and fake payment / AI providers.

**Tenant isolation.** Every table carries `tenant_id`, every repository query filters on it, and the
tenant always comes from the signed access token (dashboard) or the resolved host (public site),
never from the request body. Another tenant's record answers 404. `test/isolation.test.ts` and the
module tests check this route by route.

**Images.** Uploads are validated, stored under `tenants/{id}/assets/{id}/`, and turned into WebP
thumb / medium / large variants with EXIF (including GPS) stripped. Draft images are served through
short-lived signed URLs; published images are public and cached for a year.

**Payments.** Each artist connects their own Chapa account; keys are encrypted with AES-256-GCM.
Checkout holds a piece for 15 minutes. Payments are confirmed by verifying with Chapa (amount and
currency checked) from both the signed webhook and the return page, idempotently; a paid artwork is
marked sold automatically.

**AI assistant.** Drafts artwork titles, descriptions, stories and tags from the cover image; suggests
new work; answers questions about the artist's own catalog and sales; writes a weekly journal summary.
The model only ever sees the calling artist's data. Drafts are stored as suggestions and nothing
changes until the artist applies the parts they want. Usage is metered per artist per month
(`tenants.ai_monthly_token_limit`, default 200k tokens). Without `ANTHROPIC_API_KEY` the assistant
says it is not set up.

## Run it locally

Needs Node 20+, pnpm (`corepack enable`) and Docker.

```bash
pnpm install
docker compose -f infra/docker-compose.yml up -d     # Postgres + MinIO
cp apps/api/.env.example apps/api/.env               # set JWT_SECRET, ENCRYPTION_KEY, admin login
pnpm db:migrate
SEED_DEMO_TENANTS=true pnpm db:seed                  # platform admin + demo artists "seifu" and "artist-b"
pnpm --filter @platform/api import:seifu             # optional: Seifu's 35 paintings, profile and pages

pnpm dev:api          # http://localhost:4000
pnpm dev:dashboard    # http://localhost:5173
pnpm dev:web          # http://seifu.localhost:3000 and http://artist-b.localhost:3000
pnpm dev:marketplace  # http://localhost:5174
```

Demo logins (from the seed): `admin@example.com` / the `ADMIN_PASSWORD` you set,
`seifu@example.com` / `seifu-demo-password`, `artistb@example.com` / `artistb-demo-password`.

`*.localhost` resolves to your machine in modern browsers. To pin one artist on plain
`localhost:3000`, set `DEV_TENANT_HOST=seifu.localhost` in `apps/web/.env`.

Checks: `pnpm typecheck`, `pnpm lint`, `pnpm test` (API tests need the `platform_test` database that
`infra/init-test-db.sql` creates), `pnpm build`.

## Onboard a new artist

1. Sign in to the dashboard as the platform admin and open **Tenants (admin)**.
2. Enter the artist's name, a slug (e.g. `hana`) and their login. This creates the workspace, the
   owner account, default pages, and the site at `hana.<PLATFORM_DOMAIN>`.
3. The artist signs in, fills in **Profile**, picks a theme in **Website**, uploads work in
   **Artworks** and publishes it.
4. Optional: in **Settings** they add a custom domain (point its DNS A record at the server) and
   connect Chapa to take payments online. Until then the site shows "Inquire to buy".

## Marketplace (phase 1: artist sign-up and listings)

Artists can sign up themselves and list their work on a shared marketplace.

- **Apply.** Artists apply at `/apply` on the dashboard with their name, email, a password they
  choose, location, mediums, a short statement and links to their work. The form is rate-limited
  and has a honeypot field for bots.
- **Approve.** Platform admins review applications in **Applications**. Approving one creates the
  workspace, owner login (with the password the artist chose), website and subdomain, and copies
  the artist's location and statement onto their profile. Rejecting keeps a note.
- **List.** In the artwork editor, the **Marketplace** panel collects what buyers filter by and
  shipping needs: width, height, depth, weight, framed, ready to hang, style and subject. It lists
  what is still missing, then sends the artwork to **Listing review**. Admins approve it (live) or
  send it back with a note. Trusted artists skip review.
- **Get ready.** The artist's **Marketplace** page shows an onboarding checklist (profile, ships-from
  country, payments, first listing), shipping settings and every artwork's listing status.
- **Settings.** **Marketplace settings** holds the marketplace's name, its domain and the platform
  commission, which is kept between 1% and 2% (default 1.5%).

## Marketplace site (phase 2: browse and search)

`apps/marketplace` is the site buyers use. It is called **Tibeb Art** and will live on
`tibebart.com` (register the domain, then add it to the marketplace's Vercel project). An admin can
change the name and domain under *Admin → Marketplace settings*. It reads only live
listings of published artworks from active artists, through `/public/marketplace/*`.

- **Home**: newest work, styles, price shortcuts and featured artists.
- **Browse** (`/art`): search by title, artist, medium, style or tags, and filter by style, subject,
  size, orientation, price (in one currency), ships-from country and availability. Filters live in
  the URL, so a filtered page can be shared.
- **Artwork** (`/art/:artist/:artwork`): photos, price, size in cm and inches, shipping notes,
  details, the artist, more from the artist and similar work. "Ask to buy" sends an inquiry to the
  artist's dashboard inbox until checkout arrives.
- **Artists** (`/artists`) and **artist pages** (`/artists/:artist`) with bio, statement, a link to
  the artist's own website, and available and sold work.
- **SEO**: on Vercel, artwork and artist pages are served with their own title, description,
  Open Graph image and schema.org data, and `/sitemap.xml` lists every live page.

Checkout with the commission split, offers and payouts come in later phases.

## Add a website theme

1. Add the key to `themeKeys` in `packages/contracts/src/site.ts`.
2. Create `apps/web/src/themes/<key>/` with a default-exported component that renders its own
   `<Routes>`. Read data with `useSite()`, `usePage(slug)`, `useBlocks(slug, type)` from
   `src/platform/SiteProvider.tsx`, submit forms with `src/platform/forms.ts`, and use
   `src/platform/useOrderStatus.ts` for the payment return page. `themes/minimal/` is a compact example.
3. Register it in `apps/web/src/themes/index.ts` (lazy-loaded) and add its colour tokens under
   `:root[data-theme='<key>']` in `apps/web/src/index.css`. Artist branding arrives as `--brand-*`
   variables; fall back to your defaults.
4. Describe it in `themeInfo` in `apps/dashboard/src/pages/WebsitePage.tsx` so artists can pick it.

## Deploy on Vercel

All three apps run on Vercel as three projects from this repository. Vercel has no database or
image storage of its own that fits, so Postgres and S3-compatible storage come from
[Supabase](https://supabase.com) (one free project covers both).

| Vercel project | Root Directory | What it is |
| --- | --- | --- |
| `seifu-api` | `apps/api` | The API as one Vercel function (`api/index.js`, built from `src/vercel.ts`) |
| `seifu-arts` | `apps/web` | The public website; `api/proxy.ts` forwards `/api/*` to the API |
| `seifu-dashboard` | `apps/dashboard` | The dashboard; `api/proxy.ts` forwards `/api/*` so the login cookie stays same-origin |
| `seifu-marketplace` | `apps/marketplace` | The marketplace buyers browse; `api/page.ts` fills in page titles and previews, `api/sitemap.ts` serves the sitemap |

Each app's `vercel.json` holds its build settings, so on import only the Root Directory needs
choosing. Pushing to `main` deploys all three; pull requests get preview deploys.

**1. Supabase.** Create a project. From *Connect*, copy the *Transaction pooler* URI (port 6543)
and the *Session pooler* URI (port 5432). In *Storage*, create a private bucket named
`artist-platform`, then under *Storage → S3 Connection* create an access key and note the endpoint
and region.

**2. API project** (`apps/api`). Environment variables:

```
NODE_ENV=production
DATABASE_URL=<transaction pooler URI>
MIGRATION_DATABASE_URL=<session pooler URI>
JWT_SECRET=<openssl rand -base64 48>
ENCRYPTION_KEY=<openssl rand -base64 32, never change it>
STORAGE_DRIVER=s3
S3_ENDPOINT=<Supabase S3 endpoint>   S3_REGION=<region>   S3_BUCKET=artist-platform
S3_ACCESS_KEY=<key id>               S3_SECRET_KEY=<secret>
PUBLIC_API_URL=https://seifu-api.vercel.app
DASHBOARD_ORIGIN=https://seifu-dashboard.vercel.app
SITE_URL_TEMPLATE=https://seifu-arts.vercel.app
PLATFORM_DOMAIN=<your domain, or a placeholder such as seifu-arts.local>
ADMIN_EMAIL=<you>   ADMIN_PASSWORD=<strong password>
SEED_DEMO_TENANTS=true      # creates the "seifu" workspace on the first deploy
ANTHROPIC_API_KEY=          # optional, turns on the AI assistant
```

Every production deploy runs the migrations and makes sure the admin exists
(`scripts/vercel-release.sh`); preview deploys leave the database alone. Background jobs run inline
(`JOB_DRIVER=inline`) because Vercel has no long-running worker. Uploads over 4 MB are scaled down
in the browser first, because Vercel caps request bodies at 4.5 MB.

**3. Website project** (`apps/web`): `API_URL=https://seifu-api.vercel.app` and
`SITE_TENANT_HOST=seifu.<PLATFORM_DOMAIN>`. The pin is what tells the API that visitors to the
`vercel.app` address want Seifu's site. Once the site has its own domain (added in the dashboard's
Settings and in Vercel), remove `SITE_TENANT_HOST` and the visitor's host picks the artist again.

**4. Dashboard project** (`apps/dashboard`): `API_URL=https://seifu-api.vercel.app`.

**4b. Marketplace project** (`apps/marketplace`): `API_URL=https://seifu-api.vercel.app` and
`VITE_DASHBOARD_URL=https://seifu-dashboard.vercel.app` (where the "Sell your art" links go).

**5. Seifu's paintings.** Add the API's `DATABASE_URL` (session pooler), `JWT_SECRET`,
`ENCRYPTION_KEY` and `S3_*` values as GitHub Actions secrets, then run *Actions → Import Seifu's
paintings* once.

Then sign in to the dashboard as `seifu@example.com` / `seifu-demo-password` and change the
password straight away.

## Deploy on your own server

`infra/docker-compose.prod.yml` runs everything on one server: Postgres, MinIO, the API (migrates on
start), the sites server, the dashboard (nginx, proxying `/api`), and Caddy for HTTPS. Caddy issues
certificates on demand for artist subdomains and custom domains, asking the API (`/tls/allowed`)
first so only real artist hosts get one.

```bash
cp infra/.env.prod.example infra/.env.prod   # fill in secrets and your domain
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod up -d
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod exec api node dist/scripts/seed.js
```

DNS: point `app.<domain>` and `*.<domain>` at the server. Pushing to `main` builds the three images
and publishes them to GHCR (`.github/workflows/release.yml`); `docker compose pull && up -d` updates.
