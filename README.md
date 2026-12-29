# Mini SaaS

Mini SaaS is a multi-surface Next.js 16 marketplace for showcasing and selling micro SaaS automations:

- **Marketing site** (`/`) with hero, category grid, value props, and CTA panel.
- **Marketplace browse + detail** (`/apps`, `/apps/[slug]`) backed by Supabase. The flagship workspace remains at `/apps/corbin-email-guru`.
- **Creator surfaces** (`/dashboard`, `/onboarding`) for listings, payouts, installs, and Stripe Connect.
- **Auth** (`/login`) with email + password and magic links via Supabase Auth.
- **API** for apps, creator metrics, Connect onboarding, and Stripe webhooks.

Built with **Next.js 16**, **TypeScript**, **Tailwind**, **shadcn/ui**, **framer-motion**, **Supabase**, and **Stripe Connect**.

## Getting Started

```bash
npm install
cp .env.example .env.local
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000) for the marketing surface, or jump to:

- `/apps` – marketplace browse grid
- `/apps/corbin-email-guru` – flagship productivity app
- `/dashboard` – creator console (signed-in)
- `/onboarding` – Stripe Connect onboarding (signed-in)
- `/login` – sign in / sign up

## Environment Variables

Create `.env.local` from `.env.example`. Never commit secrets.

```
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Supabase → Project Settings → API
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_KEY=

# Stripe → Developers → API keys, Connect, Webhooks
STRIPE_PUBLISHABLE_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
```

Notes:

- `SUPABASE_SERVICE_ROLE_KEY` is accepted as an alias of `SUPABASE_SERVICE_KEY`.
- `NEXT_PUBLIC_SITE_URL` is used for auth redirects and Stripe Account Link return/refresh URLs.
- In the Supabase dashboard, add `http://localhost:3000/auth/callback` (and your production URL) to **Authentication → URL Configuration → Redirect URLs**.
- For local password sign-in without clicking email links, disable **Confirm email** under **Authentication → Providers → Email**, or use the magic-link path.

## Apply schema and seed

In the Supabase SQL editor, run these files in order:

1. [`supabase/schema.sql`](supabase/schema.sql) — tables, indexes, RLS, signup trigger, `creator_metrics()` RPC, collaboration tables
2. [`supabase/seed.sql`](supabase/seed.sql) — sample creators, apps, installs, and payouts

If the project already has the base schema, apply [`supabase/migrations/20261106151749_creator_collaborations.sql`](supabase/migrations/20261106151749_creator_collaborations.sql) instead of re-running the whole schema. Collaboration suggestions are off until a creator opts in.

Both scripts are idempotent (`IF NOT EXISTS` / `ON CONFLICT`).

### Platforms, categories, and open source

`/apps` keeps workflow **category** chips (`Sales Ops`, `Inbox`, …) separate from **Built with** chips (Grok, Claude, OpenAI, Gemini, Llama, Mistral, DeepSeek, Qwen, Ollama, Hugging Face, LangChain, n8n, Flowise, plus any custom name a creator typed). Buyers can also filter **Open source** and **Self-hosted**. Platform names are plain text. No platform is required.

Creators set these fields on the listing form. Open source products can still be paid. `repository_url` is public metadata, not a download or license-key delivery.

If this project already has the schema, run this file in the Supabase SQL editor (safe to re-run). Do not apply it from the app build, and do not run it against a shared database from this branch until you intend to migrate:

[`supabase/migrations/20261229180000_listing_platforms.sql`](supabase/migrations/20261229180000_listing_platforms.sql)

The app still renders existing listings if it is deployed before that SQL runs. Platform filters then fall back to matching names in `apps.tags`.

After pulling this change, re-run the seed so the new listings appear:

```bash
supabase db query -f supabase/seed.sql
```

Or paste [`supabase/seed.sql`](supabase/seed.sql) into the Supabase SQL editor. Existing rows upsert in place.

CLI equivalent if you use the Supabase CLI and are linked to a project:

```bash
supabase db query -f supabase/schema.sql
supabase db query -f supabase/seed.sql
```

Seed creators are storefront-only (no `auth.users` row). Signing up in the app creates a separate creator profile via the `handle_new_user` trigger.

## Listing images

Creators add one cover and up to five gallery images from **Upload new app** or **Edit** on the dashboard. Buyers see the cover on marketplace cards and the gallery on the listing page. Listings with no images keep working and show a placeholder.

`apps.description` is plain text, so images are not embedded in the description. Paths are saved on `cover_image_path` and `gallery_image_paths`. Files live in the private Storage bucket `listing-images`. The site signs those objects for `next/image` (one hour).

A new database gets the columns, bucket, and policies from [`supabase/schema.sql`](supabase/schema.sql). If the project already has the schema, run this file in the Supabase SQL editor instead (it is safe to re-run):

[`supabase/migrations/20261110153000_listing_images.sql`](supabase/migrations/20261110153000_listing_images.sql)

That file:

1. Adds the image columns. Existing rows get a null cover and an empty gallery.
2. Creates the private `listing-images` bucket with a 5 MB limit and PNG, JPEG, WEBP, and GIF only.
3. Lets only the listing owner upload, replace, or delete objects under `{listing-id}/{file}`.
4. Lets anyone read objects whose listing is `approved` or `published`. Draft images stay private. Signed URLs use that read policy.

The app checks type and size again before it stores a file and before it saves a new path onto the listing. `next/image` allows `https://<project>.supabase.co/storage/v1/object/sign/listing-images/**`. The production host `skpjpbhkxntmlcuzzjee.supabase.co` is included. Set `NEXT_PUBLIC_SUPABASE_URL` at build time to allow another `*.supabase.co` host.

Uploads and image display need this SQL plus the Supabase env vars. The production build does not call Storage.

```bash
npm run test:listing-images
```

## Test auth

1. Start the app with env vars set: `npm run dev`
2. Open `/dashboard` while signed out — you should land on `/login?next=/dashboard`
3. Create an account (email + password) or request a magic link
4. Confirm email if required, then sign in
5. `/dashboard` and `/onboarding` should load; **Log out** in the header should return you to `/login`

## Test Stripe Connect + webhook

1. Enable **Connect** (Express accounts) in the Stripe dashboard
2. From `/onboarding`, save a studio name + country, then **Continue to payouts**
3. Complete the Stripe-hosted Account Link (test mode)
4. On return (`/onboarding?stripe=return`), charges/payouts flags should update after Stripe redirects and/or the webhook runs

Forward webhooks with [Stripe CLI](https://stripe.com/docs/stripe-cli):

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Copy the CLI `whsec_...` value into `STRIPE_WEBHOOK_SECRET`, then trigger an event:

```bash
stripe trigger account.updated
```

`POST /api/stripe/webhook` verifies the signature, stores the event on `webhook_events` (primary key = Stripe event id), and updates `creators.stripe_account_id` / onboarding flags for Connect events (`account.updated`, `capability.updated`, `account.application.deauthorized`).

## API

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/apps?q=&category=&built_with=&open_source=&self_hosted=&featured=` | public | List published apps |
| `POST` | `/api/apps` | creator | Create a listing |
| `GET` | `/api/creator/metrics` | creator | Dashboard RPC + related rows |
| `GET` | `/api/creator/onboarding` | creator | Profile + Stripe sync |
| `POST` | `/api/creator/onboarding` | creator | Save profile; create Express Account Link |
| `POST` | `/api/stripe/webhook` | Stripe signature | Record events; update Connect status |
| `GET` | `/api/creator/collaborations` | creator | Suggestions, requests, active collaborations |
| `POST` | `/api/creator/collaborations` | creator | Request collaboration on a similar listing |
| `PATCH` | `/api/creator/collaborations/settings` | creator | Opt in or opt out of suggestions |
| `POST` | `/api/creator/collaborations/:id` | creator | Accept, decline, withdraw, or end |

See [`docs/data-model.md`](docs/data-model.md) for tables, RLS, and relationships.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js (Turbopack) |
| `npm run build` | Production build |
| `npm run start` | Run the built app |
| `npm run lint` | ESLint (flat config) |
| `npm test` | Listing image, platform, Stripe, collaboration, and delivery tests |

## Structure Highlights

```
src/app/
  page.tsx                         # Landing page
  (marketplace)/apps/page.tsx      # Marketplace browse
  (marketplace)/apps/[slug]/page.tsx
  (marketplace)/apps/corbin-email-guru/page.tsx
  (creator)/dashboard/page.tsx
  (creator)/onboarding/page.tsx
  (auth)/login/page.tsx
  auth/callback/route.ts
  api/apps/route.ts
  api/creator/onboarding/route.ts
  api/creator/metrics/route.ts
  api/stripe/webhook/route.ts
  api/creator/collaborations/route.ts
  (creator)/dashboard/collaborations/page.tsx
src/proxy.ts                       # Session refresh + protected creator routes
supabase/schema.sql
supabase/seed.sql
```

## Out of scope (this MVP)

Admin approval queue, featured-placement admin UI, app-manifest deploy hooks, production Vercel setup, malware scanning of uploaded files, and an admin review screen for deliveries. Accepted collaborations do not split Stripe payouts; revenue sharing is left as a follow-up.

## Stripe checkout

Paid listings use Stripe-hosted Checkout and destination charges. The listing owner is the only payout destination. The platform fee is `STRIPE_PLATFORM_FEE_PERCENT` (owner value `20`). Checkout refuses to start if that setting is missing or invalid.

Creators choose **20% per sale** or **Ad Option** on the listing form. Ad Option sets the platform fee to 0% and shows ads on that listing. Existing subscriptions keep the fee plan they started with. Ad Option stays unselectable until an ad provider is configured.

Apply the migrations in this order in the SQL editor. Do not run them from the app build, and do not apply them to production from this preview:

1. `supabase/migrations/20261106151749_creator_collaborations.sql`
2. `supabase/migrations/20261110153000_listing_images.sql`
3. `supabase/migrations/20261229180000_listing_platforms.sql`
4. `supabase/migrations/20261229190000_stripe_purchases.sql`
5. `supabase/migrations/20261229200000_app_delivery.sql`

## App delivery

Creators choose a hosted link, a private downloadable file, a repo or install guide, or more than one. A listing without a working delivery method stays a draft. Buyers open **My Purchases** for the link, a short-lived download, setup notes, and the license key.

Access stays open for paid one-time purchases. Subscriptions stay open while paid, including cancel-at-period-end, until the subscription ends. `past_due` stays open during payment retries. Full refunds and lost disputes close access.

License checks: [`docs/license-verification.md`](docs/license-verification.md).

Uploaded files are not malware-scanned, and there is no admin review screen. Both are open risks.

Webhook URLs:

- Platform: `/api/stripe/webhook`
- Connected accounts: `/api/stripe/connect-webhook`
