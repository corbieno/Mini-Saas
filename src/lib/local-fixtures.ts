import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";
import type { CollaborationOverview, MarketplaceApp, Purchase } from "@/lib/types";
import type { ListingDeliveryRecord } from "@/lib/listing-delivery";

export const LOCAL_FIXTURE_COOKIE = "mini_saas_local_fixture";

export function localFixturesEnabled() {
  return process.env.MINI_SAAS_LOCAL_FIXTURES === "1" && process.env.VERCEL !== "1";
}

export async function localFixtureSessionActive() {
  if (!localFixturesEnabled()) return false;
  const store = await cookies();
  return store.get(LOCAL_FIXTURE_COOKIE)?.value === "1";
}

export function localFixtureUser(): User {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    email: "buyer@example.test",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
    created_at: new Date().toISOString(),
  } as User;
}

export const LOCAL_FIXTURE_LISTING: MarketplaceApp = {
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  title: "Harbor Desk",
  slug: "harbor-desk",
  category: "Operations",
  summary: "A local sample listing used to preview checkout and delivery.",
  description: "This listing exists only in the local preview fixture.",
  pricing_model: "subscription",
  price: 24,
  currency: "usd",
  status: "approved",
  featured: true,
  tags: ["Preview"],
  creator_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  creator_name: "Local Preview Studio",
  cover_image_path: null,
  cover_image_url: null,
  gallery_images: [],
  built_with: ["Grok"],
  no_ai: false,
  source_kind: null,
  repository_url: null,
  license: null,
  hosting_model: "hosted",
  fee_plan: "percent",
  delivery_ready: true,
};

export const LOCAL_FIXTURE_PURCHASE: Purchase = {
  id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
  buyer_user_id: "11111111-1111-4111-8111-111111111111",
  buyer_email: "buyer@example.test",
  app_id: LOCAL_FIXTURE_LISTING.id,
  creator_id: LOCAL_FIXTURE_LISTING.creator_id ?? "",
  pricing_model: "subscription",
  fee_plan: "percent",
  status: "paid",
  amount_cents: 2400,
  platform_fee_cents: 480,
  processing_fee_cents: 0,
  creator_amount_cents: 1920,
  platform_fee_percent: 20,
  currency: "usd",
  stripe_checkout_session_id: "cs_local_preview",
  stripe_payment_intent_id: null,
  stripe_subscription_id: "sub_local_preview",
  stripe_customer_id: "cus_local_preview",
  stripe_invoice_id: null,
  current_period_end: null,
  cancel_at_period_end: false,
  refunded_cents: 0,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  apps: { title: LOCAL_FIXTURE_LISTING.title, slug: LOCAL_FIXTURE_LISTING.slug },
};

export const LOCAL_FIXTURE_DELIVERY: ListingDeliveryRecord = {
  app_id: LOCAL_FIXTURE_LISTING.id,
  hosted_enabled: true,
  hosted_url: "https://example.test/harbor-desk",
  file_enabled: true,
  file_path: `${LOCAL_FIXTURE_LISTING.id}/harbor-desk.zip`,
  file_name: "harbor-desk.zip",
  repo_enabled: true,
  repo_url: "https://example.test/harbor-desk-repo",
  install_guide: "Download the archive, copy .env.example, then start the app.",
  instructions: "Use the license key on first launch.",
};

export const LOCAL_FIXTURE_COLLABORATIONS: CollaborationOverview = {
  creator_id: LOCAL_FIXTURE_LISTING.creator_id ?? "",
  settings: { creator_id: LOCAL_FIXTURE_LISTING.creator_id ?? "", suggestions_enabled: true },
  suggestions: [
    {
      requester_app_id: LOCAL_FIXTURE_LISTING.id,
      requester_app_title: LOCAL_FIXTURE_LISTING.title,
      requester_app_slug: LOCAL_FIXTURE_LISTING.slug,
      recipient_app_id: "99999999-9999-4999-8999-999999999999",
      recipient_app_title: "Inbox Relay",
      recipient_app_slug: "inbox-relay",
      recipient_creator_id: "00000000-0000-4000-8000-000000000003",
      recipient_name: "Analog Futures",
      score: 5,
      reasons: ["Same category", "Shared tag"],
    },
  ],
  incoming: [],
  outgoing: [],
  active: [],
  past: [],
};
