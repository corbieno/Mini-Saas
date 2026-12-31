# Data Model

| Table | Purpose | Key columns |
| --- | --- | --- |
| `creators` | Registered sellers | `id`, `user_id` (→ `auth.users`), `workspace_name`, `contact_email`, `status`, `country`, `stripe_account_id`, `charges_enabled`, `payouts_enabled`, `transfers_enabled`, `details_submitted`, `created_at` |
| `apps` | Marketplace listings | `id`, `creator_id`, `title`, `slug`, `category`, `summary`, `description`, `pricing_model`, `price`, `fee_plan`, `status`, `featured`, `tags`, `cover_image_path`, `gallery_image_paths`, `built_with`, `no_ai`, `source_kind`, `repository_url`, `license`, `hosting_model`, `created_at` |
| `purchases` | Buyer payments recorded from Stripe webhooks | `id`, `buyer_user_id`, `app_id`, `creator_id`, `pricing_model`, `fee_plan`, `status`, `amount_cents`, `platform_fee_cents`, `processing_fee_cents`, `creator_amount_cents`, Stripe ids |
| `installs` | Legacy seed/demo buyer rows. Dashboard metrics now read `purchases`. | `id`, `app_id`, `buyer_company`, `buyer_email`, `plan`, `status`, `renewal_date` |
| `payouts` | Ledger of creator payouts | `id`, `creator_id`, `amount`, `currency`, `payout_date`, `stripe_transfer_id` |
| `webhook_events` | Stripe webhook log. Retries reprocess rows that are not `processed`. | `id` (Stripe event id), `event_type`, `payload`, `processed`, `attempt_count`, `last_error` |
| `creator_collaboration_settings` | Per-creator opt-in for collaboration suggestions. Default is off. | `creator_id`, `suggestions_enabled`, `updated_at` |
| `collaboration_requests` | A request between two listings. Nothing is linked until `status = accepted`. | `requester_creator_id`, `recipient_creator_id`, `requester_app_id`, `recipient_app_id`, `message`, `status` |
| `collaboration_credits` | Public “Built in collaboration with …” line for an accepted pair. No email or message. | `app_id`, `collaboration_request_id`, `partner_name` |
| `collaboration_contacts` | Partner name and email, readable only by `owner_creator_id` while the request is accepted. | `collaboration_request_id`, `owner_creator_id`, `partner_email` |

Creator `status` values: `pending` (no Connect account), `onboarding` (Account Link in progress), `active` (charges enabled), `approved` (seed/demo storefronts).

App `status` values: `draft` (creator-only), `approved` / `published` (public marketplace).

`cover_image_path` and `gallery_image_paths` store object paths in the private `listing-images` bucket (not public URLs). Both are empty for older listings. `description` is plain text, so it does not contain inline images. Gallery length is at most 5.

`category` is the workflow label (`Sales Ops`, `Inbox`, …). `built_with` is the platform list and is independent of category. `tags` stay free-form labels; collaboration matching in PR #4 still uses `category` and `tags`. `no_ai` marks listings that use no AI platform. `source_kind` is `open_source`, `open_weight`, or null. Open-weight is labeled separately because public weights are not always open source. `repository_url` is optional public http(s) metadata, not a payment-gated download. `license` and `hosting_model` (`hosted`, `self_hosted`, `both`) are optional. Future paid delivery (files, license keys) can add columns beside these fields.

## Relationships
- `auth.users.id` → `creators.user_id`
- `creators.id` → `apps.creator_id`
- `apps.id` → `installs.app_id`
- `creators.id` → `payouts.creator_id`
- `creators.id` → `creator_collaboration_settings.creator_id`
- `creators.id` / `apps.id` → `collaboration_requests` (requester and recipient)
- Accepted requests maintain `collaboration_credits` (public name) and `collaboration_contacts` (private email)

Collaboration request `status`: `pending`, `accepted`, `declined`, `withdrawn`, `ended`.

### Collaboration matching

Suggestions compare a creator's own draft or published listing with another creator's published listing. A pair matches when any of these is true:

1. Same category and at least one shared tag or meaningful word.
2. At least two shared tags.
3. At least three shared meaningful words.

A meaningful word is a lowercase run of letters or digits, at least four characters, with a small stop-word list removed. The same check lives in `src/lib/collaboration/similarity.ts` and `private.listings_are_similar`.

### Collaboration consent

- Suggestions are off until a creator opts in. Opting out declines pending incoming requests, withdraws pending outgoing requests, and blocks new ones. Active collaborations stay until someone ends them.
- A request can be sent only when both creators are opted in, the sender owns the source listing, the target listing is published, and the listings are similar.
- The recipient accepts or declines. Withdraw is requester-only while pending. Either participant can end an accepted collaboration.
- Contact email is copied into `collaboration_contacts` only after acceptance. Public pages only read `collaboration_credits`.
- **TODO(revenue-sharing):** acceptance does not change Stripe Connect payouts. Each listing still pays its own creator.

Indexes on `apps.slug`, `apps.status`, `apps.category`, `installs.status`, `payouts.payout_date`, and `creators.stripe_account_id`.

## RLS (summary)
- **Public / anon**: read `apps` with status `approved` or `published`; read `creators` with status `approved` or `active`.
- **Authenticated creators**: update only `workspace_name`, `contact_email`, and `country` on their `creators` row; full read/write on their `apps`; read sales of their apps and their own `payouts`.
- **Buyers**: read their own `purchases`.
- **`webhook_events`**: no anon/authenticated policies (service role only).
- Creators cannot change `stripe_account_id`, charges/payouts/transfers flags, or approval `status` through the Data API.
- **`creator_collaboration_settings`**: authenticated users can read the opt-in flag (so suggestions can skip opted-out creators) and insert/update only their own row.
- **`collaboration_requests`**: select/update only if the caller is the requester or recipient. Insert only as yourself, status `pending`, against a published listing owned by an opted-in creator. Status changes are checked again by `private.enforce_collaboration_request_update` (accept is recipient-only, withdraw is requester-only, end is either participant, and both must still be opted in to accept).
- **`collaboration_credits`**: public read. No write policies; rows are maintained when a request is accepted or ended.
- **`collaboration_contacts`**: a creator can read only rows where they are `owner_creator_id`.
- New auth users get a `creators` row via `handle_new_user`. A creator insert also creates a collaboration settings row (suggestions off).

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
- `GET /api/creator/collaborations` – suggestions, incoming, outgoing, active, and the opt-in flag
- `POST /api/creator/collaborations` – request collaboration on a similar published listing
- `PATCH /api/creator/collaborations/settings` – opt in or opt out
- `POST /api/creator/collaborations/:id` – `accept`, `decline`, `withdraw`, or `end`
