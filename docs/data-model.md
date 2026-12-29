# Data Model

| Table | Purpose | Key columns |
| --- | --- | --- |
| `creators` | Registered sellers | `id`, `user_id` (→ `auth.users`), `workspace_name`, `contact_email`, `status`, `country`, `stripe_account_id`, `charges_enabled`, `payouts_enabled`, `transfers_enabled`, `details_submitted`, `created_at` |
| `apps` | Marketplace listings | `id`, `creator_id`, `title`, `slug`, `category`, `summary`, `description`, `pricing_model`, `price`, `fee_plan`, `status`, `featured`, `tags`, `cover_image_path`, `gallery_image_paths`, `built_with`, `no_ai`, `source_kind`, `repository_url`, `license`, `hosting_model`, `created_at` |
| `purchases` | Buyer payments recorded from Stripe webhooks | `id`, `buyer_user_id`, `app_id`, `creator_id`, `pricing_model`, `fee_plan`, `status`, `amount_cents`, `platform_fee_cents`, `processing_fee_cents`, `creator_amount_cents`, Stripe ids |
| `installs` | Legacy seed/demo buyer rows. Dashboard metrics now read `purchases`. | `id`, `app_id`, `buyer_company`, `buyer_email`, `plan`, `status`, `renewal_date` |
| `payouts` | Ledger of creator payouts | `id`, `creator_id`, `amount`, `currency`, `payout_date`, `stripe_transfer_id` |
| `webhook_events` | Stripe webhook log. Retries reprocess rows that are not `processed`. | `id` (Stripe event id), `event_type`, `payload`, `processed`, `attempt_count`, `last_error` |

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
- **Authenticated creators**: update only `workspace_name`, `contact_email`, and `country` on their `creators` row; full read/write on their `apps`; read sales of their apps and their own `payouts`.
- **Buyers**: read their own `purchases`.
- **`webhook_events`**: no anon/authenticated policies (service role only).
- Creators cannot change `stripe_account_id`, charges/payouts/transfers flags, or approval `status` through the Data API.
- New auth users get a `creators` row via `handle_new_user`.

## API Surface
- `GET /api/apps` – list + filters (`q`, `category`, `built_with`, `open_source`, `self_hosted`, `featured`, `status`). `category` matches workflow values (`Sales Ops`, `Marketing`, …). `built_with` matches `apps.built_with` and, for older rows, platform names still stored in `tags`. A legacy `category=Grok` query is treated as `built_with=Grok`.
- `POST /api/apps` – create a listing (signed-in creator)
- `PATCH /api/apps/:id` – update that creator's listing text and, when sent, image paths
- `POST /api/apps/:id/images` – upload one PNG, JPEG, WEBP, or GIF up to 5 MB
- `DELETE /api/apps/:id/images` – delete an upload that is not currently saved on the listing
- `GET /api/creator/metrics` – dashboard stats via `creator_metrics()` RPC plus apps/installs/payouts
- `GET /api/creator/onboarding` – current creator + live Stripe account sync
- `POST /api/creator/onboarding` – save studio details and/or create an Accounts v2 recipient Account Link
- `POST /api/checkout` – start hosted Checkout or record a free listing; price and fee plan come from the database
- `POST /api/purchases/:id/portal` – Stripe Customer Portal for subscription manage/cancel
- `POST /api/stripe/webhook` – platform events: checkout, invoices, subscriptions, refunds, disputes, v2 account events
- `POST /api/stripe/connect-webhook` – connected-account events: `account.updated`, `capability.updated`, deauthorization
