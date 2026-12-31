import assert from "node:assert/strict";
import test from "node:test";
import Stripe from "stripe";
import {
  creatorShareCents,
  dollarsToCents,
  parsePlatformFeePercent,
  platformFeeCents,
} from "../src/lib/platform-fee.ts";
import { listingCheckoutEligibility } from "../src/lib/checkout-eligibility.ts";
import { claimWebhookEvent, processClaimedWebhookEvent } from "../src/lib/webhook-events.ts";
import { estimateStripeProcessingFeeCents, readFeePlanWrite, saleFeeBreakdown } from "../src/lib/fee-plan.ts";
import { getAdProviderConfig, isAdOptionAvailable, listingShowsAds } from "../src/lib/ads/config.ts";
import { adsMayLoad } from "../src/lib/ads/consent.ts";

test("platform fee parser refuses missing and invalid values", () => {
  assert.deepEqual(parsePlatformFeePercent(undefined), { ok: false, reason: "missing" });
  assert.deepEqual(parsePlatformFeePercent(""), { ok: false, reason: "missing" });
  assert.deepEqual(parsePlatformFeePercent("0"), { ok: false, reason: "invalid" });
  assert.deepEqual(parsePlatformFeePercent("20.123"), { ok: false, reason: "invalid" });
  assert.deepEqual(parsePlatformFeePercent("101"), { ok: false, reason: "invalid" });
  assert.deepEqual(parsePlatformFeePercent("20"), { ok: true, percent: 20 });
});

test("20% fee math rounds to whole cents", () => {
  assert.equal(dollarsToCents(19.99), 1999);
  assert.equal(platformFeeCents(1999, 20), 400);
  assert.equal(creatorShareCents(1999, 20), 1599);
  assert.equal(platformFeeCents(3900, 20), 780);
  assert.equal(platformFeeCents(1, 20), 0);
  assert.equal(platformFeeCents(3, 20), 1);
});

test("webhook retry reprocesses an unprocessed event instead of dropping it", async () => {
  const rows = new Map();
  const store = {
    async insert(row) {
      if (rows.has(row.id)) return "duplicate";
      rows.set(row.id, { id: row.id, processed: false });
      return "inserted";
    },
    async get(id) {
      return rows.get(id) ?? null;
    },
    async markProcessed(id) {
      rows.get(id).processed = true;
    },
    async markFailed(id) {
      rows.get(id).processed = false;
    },
  };

  const event = { id: "evt_1", type: "checkout.session.completed", payload: {} };
  assert.equal(await claimWebhookEvent(store, event), "process");
  await assert.rejects(() =>
    processClaimedWebhookEvent(store, event.id, async () => {
      throw new Error("first attempt failed");
    }),
  );
  assert.equal(rows.get(event.id).processed, false);
  assert.equal(await claimWebhookEvent(store, event), "process");
  await processClaimedWebhookEvent(store, event.id, async () => {});
  assert.equal(await claimWebhookEvent(store, event), "duplicate");
});

test("signed fixture events verify and reject tampering", () => {
  const stripe = new Stripe("sk_test_fixture");
  const payload = JSON.stringify({
    id: "evt_test_checkout",
    object: "event",
    type: "checkout.session.completed",
    data: { object: { id: "cs_test_123", object: "checkout.session", payment_status: "paid" } },
  });
  const secret = "whsec_test_fixture_secret";
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
  const event = stripe.webhooks.constructEvent(payload, header, secret);
  assert.equal(event.type, "checkout.session.completed");
  assert.throws(() => stripe.webhooks.constructEvent(payload + " ", header, secret));
});

const paidListing = {
  id: "app_1",
  status: "published",
  pricing_model: "subscription",
  price: 39,
  currency: "usd",
  creator_id: "creator_1",
  fee_plan: "percent",
  delivery_ready: true,
};

test("seeded listings without a connected creator are not purchasable", () => {
  const result = listingCheckoutEligibility({
    listing: paidListing,
    creator: { id: "creator_1", stripe_account_id: null, transfers_enabled: false },
    paymentsConfigured: true,
    fee: { ok: true, percent: 20 },
  });
  assert.equal(result.kind, "unavailable");
});

test("checkout refuses paid listings when the fee setting is missing", () => {
  const result = listingCheckoutEligibility({
    listing: paidListing,
    creator: { id: "creator_1", stripe_account_id: "acct_123", transfers_enabled: true },
    paymentsConfigured: true,
    fee: { ok: false, reason: "missing" },
  });
  assert.equal(result.kind, "payments_unavailable");
});

test("free listings skip Stripe", () => {
  const result = listingCheckoutEligibility({
    listing: { ...paidListing, pricing_model: "free", price: 0 },
    creator: { id: "creator_1", stripe_account_id: null },
    paymentsConfigured: false,
    fee: { ok: false, reason: "missing" },
  });
  assert.equal(result.kind, "free");
});

test("percent plan uses the configured platform fee", () => {
  process.env.STRIPE_PLATFORM_FEE_PERCENT = "20";
  const breakdown = saleFeeBreakdown({ price: 39, feePlan: "percent" });
  assert.equal(breakdown.platformFeePercent, 20);
  assert.equal(breakdown.platformFeeCents, 780);
  assert.equal(breakdown.creatorAmountCents, 3120);
});

test("Ad Option is blocked until ads are configured", () => {
  const previous = process.env.AD_PROVIDER;
  const previousEnv = process.env.NODE_ENV;
  delete process.env.AD_PROVIDER;
  process.env.NODE_ENV = "production";
  assert.equal(isAdOptionAvailable(), false);
  assert.equal(readFeePlanWrite("ad_option").ok, false);
  assert.equal(listingShowsAds("ad_option"), false);
  process.env.AD_PROVIDER = previous;
  process.env.NODE_ENV = previousEnv;
});

test("development placeholder enables Ad Option and listing ads", () => {
  const previous = process.env.AD_PROVIDER;
  const previousEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  process.env.AD_PROVIDER = "dev-placeholder";
  process.env.STRIPE_PLATFORM_FEE_PERCENT = "20";
  assert.equal(getAdProviderConfig()?.developmentOnly, true);
  assert.equal(readFeePlanWrite("ad_option").ok, true);
  assert.equal(listingShowsAds("ad_option"), true);
  assert.equal(listingShowsAds("percent"), false);
  const breakdown = saleFeeBreakdown({ price: 39, feePlan: "ad_option" });
  assert.equal(breakdown.platformFeeCents, 0);
  assert.equal(breakdown.platformFeePercent, 0);
  assert.ok(breakdown.processingFeeCents > 0);
  assert.equal(breakdown.creatorAmountCents, breakdown.amountCents - breakdown.processingFeeCents);
  process.env.AD_PROVIDER = previous;
  process.env.NODE_ENV = previousEnv;
});

test("switching a listing plan does not rewrite a stored purchase breakdown", () => {
  process.env.STRIPE_PLATFORM_FEE_PERCENT = "20";
  process.env.NODE_ENV = "development";
  process.env.AD_PROVIDER = "dev-placeholder";
  const started = saleFeeBreakdown({ price: 29, feePlan: "percent" });
  const laterListingPlan = saleFeeBreakdown({ price: 29, feePlan: "ad_option" });
  assert.equal(started.feePlan, "percent");
  assert.equal(started.platformFeeCents, 580);
  assert.notEqual(laterListingPlan.platformFeeCents, started.platformFeeCents);
});

test("tracking ads wait for consent when the provider requires it", () => {
  assert.equal(adsMayLoad({ requiresConsent: true, consent: null }), false);
  assert.equal(adsMayLoad({ requiresConsent: true, consent: "denied" }), false);
  assert.equal(adsMayLoad({ requiresConsent: true, consent: "granted" }), true);
  assert.equal(adsMayLoad({ requiresConsent: false, consent: null }), true);
});

test("processing estimate is at least the common US card fee", () => {
  assert.equal(estimateStripeProcessingFeeCents(3900) >= Math.round(3900 * 0.029) + 30, true);
});
