import { PUBLIC_APP_STATUSES } from "./types.ts";
import { getPlatformFeeSetting, type PlatformFeeParse } from "./platform-fee.ts";
import { isAdOptionAvailable } from "./ads/config.ts";
import { normalizeFeePlan } from "./fee-plan.ts";
import { isSampleListing } from "./sample-catalog.ts";

export type ListingForCheckout = {
  id: string;
  slug?: string;
  status: string;
  pricing_model: string;
  price: number | null;
  currency: string;
  creator_id: string | null;
  fee_plan?: string | null;
  delivery_ready?: boolean | null;
};

export type CreatorForCheckout = {
  id: string;
  stripe_account_id: string | null;
  transfers_enabled?: boolean | null;
  payouts_enabled?: boolean | null;
} | null;

export type CheckoutEligibility =
  | { kind: "free"; reason: null }
  | { kind: "paid"; reason: null }
  | { kind: "unavailable"; reason: string }
  | { kind: "payments_unavailable"; reason: string };

export function isPublishedListing(status: string) {
  return (PUBLIC_APP_STATUSES as readonly string[]).includes(status);
}

export function isFreeListing(listing: Pick<ListingForCheckout, "pricing_model" | "price">) {
  if (listing.pricing_model === "free") {
    return true;
  }
  return listing.price === 0;
}

export function creatorCanReceiveTransfers(creator: CreatorForCheckout) {
  if (!creator?.stripe_account_id) {
    return false;
  }
  if (creator.transfers_enabled) {
    return true;
  }
  // Existing v1 Express accounts may only have payouts_enabled synced.
  return Boolean(creator.payouts_enabled);
}

export function listingCheckoutEligibility(input: {
  listing: ListingForCheckout | null;
  creator: CreatorForCheckout;
  paymentsConfigured: boolean;
  fee?: PlatformFeeParse;
}): CheckoutEligibility {
  const listing = input.listing;
  if (!listing || !isPublishedListing(listing.status)) {
    return { kind: "unavailable", reason: "This listing is not available to buy yet." };
  }

  if (!listing.creator_id || !input.creator) {
    return { kind: "unavailable", reason: "This listing is not available to buy yet." };
  }

  if (isSampleListing(listing)) {
    return { kind: "unavailable", reason: "This is an example listing. It is not for sale." };
  }

  if (listing.delivery_ready !== true) {
    return { kind: "unavailable", reason: "This listing is not available to buy yet. The creator has not added a working delivery method." };
  }

  if (isFreeListing(listing)) {
    return { kind: "free", reason: null };
  }

  if (listing.price == null || listing.price < 0) {
    return { kind: "unavailable", reason: "This listing is not available to buy yet." };
  }

  if (listing.pricing_model !== "subscription" && listing.pricing_model !== "one_time") {
    return { kind: "unavailable", reason: "This listing is not available to buy yet." };
  }

  if (!creatorCanReceiveTransfers(input.creator)) {
    return { kind: "unavailable", reason: "This listing is not available to buy yet." };
  }

  if (!input.paymentsConfigured) {
    return {
      kind: "payments_unavailable",
      reason: "Payments aren't available yet.",
    };
  }

  const fee = input.fee ?? getPlatformFeeSetting();
  if (!fee.ok) {
    return {
      kind: "payments_unavailable",
      reason:
        fee.reason === "missing"
          ? "Payments aren't available yet. The platform fee is not configured."
          : "Payments aren't available yet. The platform fee setting is invalid.",
    };
  }

  if (normalizeFeePlan(listing.fee_plan) === "ad_option" && !isAdOptionAvailable()) {
    return { kind: "unavailable", reason: "This listing is not available to buy yet." };
  }

  return { kind: "paid", reason: null };
}
