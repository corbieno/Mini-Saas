import { isListingPlatform, LISTING_PLATFORMS } from "./listing-platform.ts";

export type CreatorStatus = "pending" | "onboarding" | "active" | "approved";

export type AppStatus = "draft" | "approved" | "published";

export type MarketplaceApp = {
  id: string;
  title: string;
  slug: string;
  category: string;
  summary: string | null;
  description: string | null;
  pricing_model: string;
  price: number | null;
  currency: string;
  status: string;
  featured: boolean;
  tags: string[];
  creator_id: string | null;
  creator_name: string | null;
  cover_image_path: string | null;
  cover_image_url: string | null;
  gallery_images: { path: string; url: string | null }[];
  built_with: string[];
  no_ai: boolean;
  source_kind: "open_source" | "open_weight" | null;
  repository_url: string | null;
  license: string | null;
  hosting_model: "hosted" | "self_hosted" | "both" | null;
  fee_plan: "percent" | "ad_option";
  delivery_ready: boolean;
};

export type Creator = {
  id: string;
  user_id: string | null;
  workspace_name: string;
  contact_email: string;
  status: string;
  country: string | null;
  stripe_account_id: string | null;
  charges_enabled: boolean;
  payouts_enabled: boolean;
  details_submitted: boolean;
  transfers_enabled?: boolean;
  created_at?: string;
};

export type Install = {
  id: string;
  app_id: string;
  buyer_company: string | null;
  buyer_email: string | null;
  plan: string | null;
  status: string;
  renewal_date: string | null;
  created_at: string;
  apps?: { title: string; slug: string } | { title: string; slug: string }[] | null;
};

export type Payout = {
  id: string;
  creator_id: string;
  amount: number;
  currency: string;
  payout_date: string;
  stripe_transfer_id: string | null;
};

export type PurchaseStatus =
  | "pending"
  | "paid"
  | "past_due"
  | "cancelled"
  | "refunded"
  | "partially_refunded"
  | "disputed"
  | "failed";

export type Purchase = {
  id: string;
  buyer_user_id: string;
  buyer_email: string | null;
  app_id: string;
  creator_id: string;
  pricing_model: string;
  fee_plan: string;
  status: PurchaseStatus | string;
  amount_cents: number;
  platform_fee_cents: number;
  processing_fee_cents: number;
  creator_amount_cents: number;
  platform_fee_percent: number | null;
  currency: string;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  stripe_subscription_id: string | null;
  stripe_customer_id: string | null;
  stripe_invoice_id: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  refunded_cents: number;
  created_at: string;
  updated_at: string;
  apps?: { title: string; slug: string } | { title: string; slug: string }[] | null;
};

export type CreatorMetrics = {
  mrr: number;
  gross_mrr?: number;
  platform_fee_percent?: number | null;
  active_installs: number;
  cancelled_installs: number;
  churn_rate: number;
  apps_count: number;
  next_payout: {
    amount: number;
    currency: string;
    payout_date: string;
    stripe_transfer_id: string | null;
  } | null;
};

export const PUBLIC_APP_STATUSES = ["approved", "published"] as const;
export const LIVE_CREATOR_STATUSES = ["approved", "active"] as const;

export const APP_CATEGORIES = [
  "Sales Ops",
  "Marketing",
  "Operations",
  "Finance",
  "Inbox",
] as const;

export const MARKETPLACE_PROVIDERS = LISTING_PLATFORMS;

/**
 * Workflow category chips on `/apps`. Platform names are a separate filter
 * (`built_with`) so platforms are not mixed into categories.
 */
export const MARKETPLACE_FILTERS = ["All", ...APP_CATEGORIES] as const;

export function isMarketplaceProvider(value: string): boolean {
  return isListingPlatform(value);
}

export type CollaborationStatus = "pending" | "accepted" | "declined" | "withdrawn" | "ended";

export type CollaborationAction = "accept" | "decline" | "withdraw" | "end";

export type CollaborationSettings = {
  creator_id: string;
  suggestions_enabled: boolean;
};

export type CollaborationSuggestion = {
  requester_app_id: string;
  requester_app_title: string;
  requester_app_slug: string;
  recipient_app_id: string;
  recipient_app_title: string;
  recipient_app_slug: string;
  recipient_creator_id: string;
  recipient_name: string;
  score: number;
  reasons: string[];
};

export type CollaborationRequestView = {
  id: string;
  status: CollaborationStatus;
  message: string | null;
  created_at: string;
  responded_at: string | null;
  ended_at: string | null;
  requester_creator_id: string;
  recipient_creator_id: string;
  requester_app_id: string;
  recipient_app_id: string;
  requester_app_title: string;
  recipient_app_title: string;
  requester_name: string;
  recipient_name: string;
  requester_app_slug: string | null;
  recipient_app_slug: string | null;
};

export type ActiveCollaboration = CollaborationRequestView & {
  partner_name: string;
  partner_email: string | null;
  your_app_title: string;
  their_app_title: string;
  your_app_slug: string | null;
  their_app_slug: string | null;
};

export type CollaborationOverview = {
  creator_id: string;
  settings: CollaborationSettings;
  suggestions: CollaborationSuggestion[];
  incoming: CollaborationRequestView[];
  outgoing: CollaborationRequestView[];
  active: ActiveCollaboration[];
  past: CollaborationRequestView[];
};

export type CollaborationCredit = {
  app_id: string;
  collaboration_request_id: string;
  partner_creator_id: string;
  partner_name: string;
};
