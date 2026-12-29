# Data Model

| Table | Purpose | Key columns |
| --- | --- | --- |
| `creators` | Registered sellers | `id`, `user_id` (→ `auth.users`), `workspace_name`, `contact_email`, `status`, `country`, `stripe_account_id`, `charges_enabled`, `payouts_enabled`, `details_submitted`, `created_at` |
| `apps` | Marketplace listings | `id`, `creator_id`, `title`, `slug`, `category`, `summary`, `description`, `pricing_model`, `price`, `status`, `featured`, `tags`, `cover_image_path`, `gallery_image_paths`, `built_with`, `no_ai`, `source_kind`, `repository_url`, `license`, `hosting_model`, `created_at` |
| `installs` | Buyer subscriptions/install events | `id`, `app_id`, `buyer_company`, `buyer_email`, `plan`, `status`, `renewal_date` |
| `payouts` | Ledger of creator payouts | `id`, `creator_id`, `amount`, `currency`, `payout_date`, `stripe_transfer_id` |
| `webhook_events` | Stripe webhook log (idempotent by Stripe event id) | `id` (Stripe event id), `event_type`, `payload`, `processed` |

Creator `status` values: `pending` (no Connect account), `onboarding` (Account Link in progress), `active` (charges enabled), `approved` (seed/demo storefronts).

App `status` values: `draft` (creator-only), `approved` / `published` (public marketplace).

`cover_image_path` and `gallery_image_paths` store object paths in the private `listing-images` bucket (not public URLs). Both are empty for older listings. `description` is plain text, so it does not contain inline images. Gallery length is at most 5.

`category` is the workflow label (`Sales Ops`, `Inbox`, …). `built_with` is the platform list and is independent of category. `tags` stay free-form labels; collaboration matching in PR #4 still uses `category` and `tags`. `no_ai` marks listings that use no AI platform. `source_kind` is `open_source`, `open_weight`, or null. Open-weight is labeled separately because public weights are not always open source. `repository_url` is optional public http(s) metadata, not a payment-gated download. `license` and `hosting_model` (`hosted`, `self_hosted`, `both`) are optional. Future paid delivery (files, license keys) can add columns beside these fields.

## Relationships
- `auth.users.id` → `creators.user_id`
- `creators.id` → `apps.creator_id`
- `apps.id` → `installs.app_id`
- `creators.id` → `payouts.creator_id`

Indexes on `apps.slug`, `apps.status`, `apps.category`, `installs.status`, `payouts.payout_date`, and `creators.stripe_account_id`.

## RLS (summary)
- **Public / anon**: read `apps` with status `approved` or `published`; read `creators` with status `approved` or `active`.
- **Authenticated creators**: full read/write on their own `creators` row and `apps`; read `installs` for their apps and their own `payouts`.
- **`webhook_events`**: no anon/authenticated policies (service role only).
- New auth users get a `creators` row via `handle_new_user`.

## API Surface
- `GET /api/apps` – list + filters (`q`, `category`, `built_with`, `open_source`, `self_hosted`, `featured`, `status`). `category` matches workflow values (`Sales Ops`, `Marketing`, …). `built_with` matches `apps.built_with` and, for older rows, platform names still stored in `tags`. A legacy `category=Grok` query is treated as `built_with=Grok`.
- `POST /api/apps` – create a listing (signed-in creator)
- `PATCH /api/apps/:id` – update that creator's listing text and, when sent, image paths
- `POST /api/apps/:id/images` – upload one PNG, JPEG, WEBP, or GIF up to 5 MB
- `DELETE /api/apps/:id/images` – delete an upload that is not currently saved on the listing
- `GET /api/creator/metrics` – dashboard stats via `creator_metrics()` RPC plus apps/installs/payouts
- `GET /api/creator/onboarding` – current creator + live Stripe account sync
- `POST /api/creator/onboarding` – save studio details and/or create a Stripe Connect Express Account Link
- `POST /api/stripe/webhook` – verify signatures, persist events, update Connect status
