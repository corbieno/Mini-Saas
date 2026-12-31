import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/data/creators";
import { findActivePurchase } from "@/lib/data/purchases";
import { listingCheckoutEligibility } from "@/lib/checkout-eligibility";
import { onPurchaseReadyForDelivery } from "@/lib/delivery";
import { getSiteUrl, isPaymentsConfigured, isStripeConfigured } from "@/lib/env";
import { applicationFeeCentsForCheckout, normalizeFeePlan, saleFeeBreakdown } from "@/lib/fee-plan";
import { checkoutIntegrationIdentifier, getStripeClient } from "@/lib/stripe";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { PUBLIC_APP_STATUSES } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ListingRow = {
  id: string;
  slug: string;
  title: string;
  status: string;
  pricing_model: string;
  price: number | string | null;
  currency: string;
  creator_id: string | null;
  fee_plan?: string | null;
  delivery_ready?: boolean | null;
};

type CreatorRow = {
  id: string;
  user_id: string | null;
  stripe_account_id: string | null;
  transfers_enabled?: boolean | null;
  payouts_enabled?: boolean | null;
};

export async function POST(request: Request) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Payments aren't available yet." }, { status: 503 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  if (!slug) {
    return NextResponse.json({ error: "Listing is required" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: listing, error: listingError } = await admin
    .from("apps")
    .select("id, slug, title, status, pricing_model, price, currency, creator_id, fee_plan, delivery_ready")
    .eq("slug", slug)
    .maybeSingle();

  if (listingError && /delivery_ready/i.test(listingError.message)) {
    return NextResponse.json({ error: "This listing is not available to buy yet." }, { status: 409 });
  }

  if (listingError || !listing) {
    return NextResponse.json({ error: "This listing is not available to buy yet." }, { status: 404 });
  }

  const app = listing as ListingRow;
  if (!PUBLIC_APP_STATUSES.includes(app.status as (typeof PUBLIC_APP_STATUSES)[number]) || !app.creator_id) {
    return NextResponse.json({ error: "This listing is not available to buy yet." }, { status: 409 });
  }

  const { data: creator } = await admin
    .from("creators")
    .select("id, user_id, stripe_account_id, transfers_enabled, payouts_enabled")
    .eq("id", app.creator_id)
    .maybeSingle();

  const creatorRow = (creator as CreatorRow | null) ?? null;
  if (creatorRow?.user_id && creatorRow.user_id === user.id) {
    return NextResponse.json({ error: "You cannot buy your own listing." }, { status: 400 });
  }

  const price = app.price == null ? null : Number(app.price);
  const eligibility = listingCheckoutEligibility({
    listing: {
      id: app.id,
      status: app.status,
      pricing_model: app.pricing_model,
      price,
      currency: app.currency,
      creator_id: app.creator_id,
      fee_plan: app.fee_plan,
      slug: app.slug,
      delivery_ready: app.delivery_ready === true,
    },
    creator: creatorRow,
    paymentsConfigured: isPaymentsConfigured() || (price === 0 || app.pricing_model === "free"),
  });

  if (eligibility.kind === "unavailable" || eligibility.kind === "payments_unavailable") {
    return NextResponse.json({ error: eligibility.reason }, { status: eligibility.kind === "payments_unavailable" ? 503 : 409 });
  }

  const existing = await findActivePurchase(user.id, app.id);
  if (existing && existing.status !== "pending") {
    return NextResponse.json({ url: `/purchases/${existing.id}`, existing: true });
  }

  if (eligibility.kind === "free") {
    const { data: purchase, error } = await admin
      .from("purchases")
      .insert({
        buyer_user_id: user.id,
        buyer_email: user.email ?? null,
        app_id: app.id,
        creator_id: app.creator_id,
        pricing_model: "free",
        fee_plan: "free",
        status: "paid",
        amount_cents: 0,
        platform_fee_cents: 0,
        processing_fee_cents: 0,
        creator_amount_cents: 0,
        platform_fee_percent: 0,
        currency: app.currency || "usd",
      })
      .select("id")
      .single();

    if (error || !purchase) {
      return NextResponse.json({ error: "Could not record this free listing." }, { status: 500 });
    }

    await onPurchaseReadyForDelivery({
      id: purchase.id,
      app_id: app.id,
      buyer_user_id: user.id,
      status: "paid",
    });

    return NextResponse.json({ url: `/purchases/${purchase.id}` });
  }

  if (!isStripeConfigured() || !creatorRow?.stripe_account_id || price == null) {
    return NextResponse.json({ error: "Payments aren't available yet." }, { status: 503 });
  }

  const feePlan = normalizeFeePlan(app.fee_plan);
  let breakdown;
  try {
    breakdown = saleFeeBreakdown({ price, feePlan });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Payments aren't available yet.";
    return NextResponse.json({ error: message }, { status: 503 });
  }

  const { data: purchase, error: purchaseError } = await admin
    .from("purchases")
    .insert({
      buyer_user_id: user.id,
      buyer_email: user.email ?? null,
      app_id: app.id,
      creator_id: app.creator_id,
      pricing_model: app.pricing_model === "one_time" ? "one_time" : "subscription",
      fee_plan: feePlan,
      status: "pending",
      amount_cents: breakdown.amountCents,
      platform_fee_cents: breakdown.platformFeeCents,
      processing_fee_cents: breakdown.processingFeeCents,
      creator_amount_cents: breakdown.creatorAmountCents,
      platform_fee_percent: breakdown.platformFeePercent,
      currency: app.currency || "usd",
    })
    .select("id")
    .single();

  if (purchaseError || !purchase) {
    return NextResponse.json({ error: "Could not start checkout." }, { status: 500 });
  }

  const siteUrl = getSiteUrl(request);
  const applicationFee = applicationFeeCentsForCheckout(breakdown);
  const stripe = getStripeClient();
  const mode = app.pricing_model === "one_time" ? "payment" : "subscription";

  try {
    const session = await stripe.checkout.sessions.create({
      mode,
      client_reference_id: purchase.id,
      customer_email: user.email ?? undefined,
      success_url: `${siteUrl}/purchases/complete?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/apps/${app.slug}`,
      integration_identifier: checkoutIntegrationIdentifier(),
      metadata: {
        purchase_id: purchase.id,
        app_id: app.id,
        creator_id: app.creator_id,
        fee_plan: feePlan,
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: (app.currency || "usd").toLowerCase(),
            unit_amount: breakdown.amountCents,
            product_data: { name: app.title },
            ...(mode === "subscription" ? { recurring: { interval: "month" } } : {}),
          },
        },
      ],
      ...(mode === "payment"
        ? {
            payment_intent_data: {
              application_fee_amount: applicationFee,
              transfer_data: { destination: creatorRow.stripe_account_id },
              metadata: { purchase_id: purchase.id, fee_plan: feePlan },
            },
          }
        : {
            subscription_data: {
              application_fee_percent: feePlan === "ad_option" ? 0 : breakdown.platformFeePercent,
              transfer_data: { destination: creatorRow.stripe_account_id },
              metadata: { purchase_id: purchase.id, fee_plan: feePlan },
            },
          }),
    });

    if (!session.url) {
      throw new Error("Stripe did not return a checkout URL");
    }

    await admin.from("purchases").update({ stripe_checkout_session_id: session.id }).eq("id", purchase.id);
    return NextResponse.json({ url: session.url });
  } catch (error) {
    await admin.from("purchases").update({ status: "failed" }).eq("id", purchase.id);
    console.error("Checkout session failed", error);
    return NextResponse.json({ error: "Payments aren't available yet." }, { status: 503 });
  }
}
