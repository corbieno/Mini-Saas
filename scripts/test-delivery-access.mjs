import assert from "node:assert/strict";
import test from "node:test";
import { accessDeniedReason, purchaseGrantsAccess } from "../src/lib/delivery-access.ts";
import { deliveryReadiness, EMPTY_DELIVERY_DRAFT } from "../src/lib/listing-delivery.ts";
import { isSampleListing } from "../src/lib/sample-catalog.ts";
import { listingCheckoutEligibility } from "../src/lib/checkout-eligibility.ts";
import { hashLicenseKey, licenseKeysMatch } from "../src/lib/license-keys.ts";

test("active purchases grant access and ended purchases do not", () => {
  assert.equal(purchaseGrantsAccess({ status: "paid", pricing_model: "one_time" }), true);
  assert.equal(purchaseGrantsAccess({ status: "paid", pricing_model: "subscription", cancel_at_period_end: true }), true);
  assert.equal(purchaseGrantsAccess({ status: "past_due", pricing_model: "subscription" }), true);
  assert.equal(purchaseGrantsAccess({ status: "partially_refunded" }), true);
  assert.equal(purchaseGrantsAccess({ status: "cancelled" }), false);
  assert.equal(purchaseGrantsAccess({ status: "refunded" }), false);
  assert.equal(purchaseGrantsAccess({ status: "disputed" }), false);
  assert.equal(purchaseGrantsAccess({ status: "pending" }), false);
  assert.match(accessDeniedReason({ status: "pending" }) ?? "", /processing/);
});

test("a listing without delivery cannot go on sale", () => {
  const empty = deliveryReadiness(EMPTY_DELIVERY_DRAFT);
  assert.equal(empty.ready, false);
  assert.ok(empty.reasons.length > 0);

  const hosted = deliveryReadiness({
    ...EMPTY_DELIVERY_DRAFT,
    hostedEnabled: true,
    hostedUrl: "https://app.example.com",
  });
  assert.equal(hosted.ready, true);

  const fileMissing = deliveryReadiness({
    ...EMPTY_DELIVERY_DRAFT,
    hostedEnabled: false,
    fileEnabled: true,
  });
  assert.equal(fileMissing.ready, false);
});

test("sample listings are not purchasable", () => {
  assert.equal(isSampleListing({ id: "10000000-0000-4000-8000-000000000002", slug: "pipeline-pulse" }), true);
  assert.equal(isSampleListing({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", slug: "stageboard" }), false);

  const result = listingCheckoutEligibility({
    listing: {
      id: "10000000-0000-4000-8000-000000000002",
      slug: "pipeline-pulse",
      status: "published",
      pricing_model: "subscription",
      price: 29,
      currency: "usd",
      creator_id: "creator_1",
      fee_plan: "percent",
      delivery_ready: true,
    },
    creator: { id: "creator_1", stripe_account_id: "acct_123", transfers_enabled: true },
    paymentsConfigured: true,
    fee: { ok: true, percent: 20 },
  });
  assert.equal(result.kind, "unavailable");
});

test("listings without delivery are not purchasable", () => {
  const result = listingCheckoutEligibility({
    listing: {
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      slug: "real-app",
      status: "published",
      pricing_model: "subscription",
      price: 29,
      currency: "usd",
      creator_id: "creator_1",
      fee_plan: "percent",
      delivery_ready: false,
    },
    creator: { id: "creator_1", stripe_account_id: "acct_123", transfers_enabled: true },
    paymentsConfigured: true,
    fee: { ok: true, percent: 20 },
  });
  assert.equal(result.kind, "unavailable");
});

test("license hashes are stable and comparable", () => {
  const hash = hashLicenseKey("ms_example");
  assert.equal(hash, hashLicenseKey("ms_example"));
  assert.equal(licenseKeysMatch(hash, hashLicenseKey("ms_example")), true);
  assert.equal(licenseKeysMatch(hash, hashLicenseKey("ms_other")), false);
});
