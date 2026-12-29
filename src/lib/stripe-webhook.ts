import type Stripe from "stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripeClient } from "@/lib/stripe";
import { onPurchaseReadyForDelivery } from "@/lib/delivery";
import { claimWebhookEvent, processClaimedWebhookEvent, type WebhookEventStore } from "@/lib/webhook-events";
import {
  clearCreatorStripeAccount,
  syncCreatorFromStripeAccount,
  syncCreatorFromStripeAccountId,
} from "@/lib/data/stripe-connect";
import { dollarsToCents, platformFeeCents } from "@/lib/platform-fee";

type PurchaseRow = {
  id: string;
  buyer_user_id: string;
  app_id: string;
  creator_id: string;
  pricing_model: string;
  status: string;
  amount_cents: number;
  platform_fee_percent: number | null;
  fee_plan: string;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  stripe_subscription_id: string | null;
  stripe_customer_id: string | null;
};

function createWebhookEventStore(): WebhookEventStore {
  const admin = createSupabaseAdminClient();

  return {
    async insert(row) {
      const { error } = await admin.from("webhook_events").insert({
        id: row.id,
        event_type: row.event_type,
        payload: row.payload as Record<string, unknown>,
        processed: false,
        attempt_count: 1,
      });

      if (error?.code === "23505") {
        const { data } = await admin.from("webhook_events").select("attempt_count").eq("id", row.id).maybeSingle();
        await admin
          .from("webhook_events")
          .update({ attempt_count: Number(data?.attempt_count ?? 1) + 1 })
          .eq("id", row.id);
        return "duplicate";
      }

      if (error) {
        throw error;
      }

      return "inserted";
    },
    async get(id) {
      const { data, error } = await admin.from("webhook_events").select("id, processed").eq("id", id).maybeSingle();
      if (error) {
        throw error;
      }
      return data;
    },
    async markProcessed(id) {
      const { error } = await admin
        .from("webhook_events")
        .update({ processed: true, processed_at: new Date().toISOString(), last_error: null })
        .eq("id", id);
      if (error) {
        throw error;
      }
    },
    async markFailed(id, message) {
      await admin.from("webhook_events").update({ processed: false, last_error: message }).eq("id", id);
    },
  };
}

async function findPurchase(filters: {
  id?: string | null;
  sessionId?: string | null;
  subscriptionId?: string | null;
  paymentIntentId?: string | null;
}): Promise<PurchaseRow | null> {
  const admin = createSupabaseAdminClient();
  let query = admin
    .from("purchases")
    .select(
      "id, buyer_user_id, app_id, creator_id, pricing_model, fee_plan, status, amount_cents, platform_fee_percent, stripe_checkout_session_id, stripe_payment_intent_id, stripe_subscription_id, stripe_customer_id",
    );

  if (filters.id) query = query.eq("id", filters.id);
  else if (filters.sessionId) query = query.eq("stripe_checkout_session_id", filters.sessionId);
  else if (filters.subscriptionId) query = query.eq("stripe_subscription_id", filters.subscriptionId);
  else if (filters.paymentIntentId) query = query.eq("stripe_payment_intent_id", filters.paymentIntentId);
  else return null;

  const { data, error } = await query.maybeSingle();
  if (error) {
    throw error;
  }
  return (data as PurchaseRow | null) ?? null;
}

async function updatePurchase(id: string, patch: Record<string, unknown>) {
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("purchases").update(patch).eq("id", id);
  if (error) {
    throw error;
  }
}

function asId(value: string | { id: string } | null | undefined) {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

async function reconcileAdOptionProcessingFee(purchase: PurchaseRow, paymentIntentId: string | null) {
  if (purchase.fee_plan !== "ad_option" || !paymentIntentId) {
    return;
  }

  const stripe = getStripeClient();
  const intent = await stripe.paymentIntents.retrieve(paymentIntentId, {
    expand: ["latest_charge.balance_transaction"],
  });
  const charge = intent.latest_charge;
  if (!charge || typeof charge === "string") {
    return;
  }

  const balanceTransaction = charge.balance_transaction;
  const exactFee =
    balanceTransaction && typeof balanceTransaction !== "string" ? balanceTransaction.fee : null;
  if (exactFee == null) {
    return;
  }

  const collected = charge.application_fee_amount ?? 0;
  const transferId = typeof charge.transfer === "string" ? charge.transfer : charge.transfer?.id ?? null;
  const applicationFeeId =
    typeof charge.application_fee === "string" ? charge.application_fee : charge.application_fee?.id ?? null;

  if (collected > exactFee && applicationFeeId) {
    await stripe.applicationFees.createRefund(applicationFeeId, { amount: collected - exactFee });
  } else if (collected < exactFee && transferId) {
    await stripe.transfers.createReversal(transferId, { amount: exactFee - collected });
  }

  await updatePurchase(purchase.id, {
    processing_fee_cents: exactFee,
    platform_fee_cents: 0,
    creator_amount_cents: Math.max(purchase.amount_cents - exactFee, 0),
    stripe_payment_intent_id: paymentIntentId,
  });
}

async function paymentIntentIdFromInvoice(invoice: Stripe.Invoice) {
  const direct = asId((invoice as Stripe.Invoice & { payment_intent?: string | Stripe.PaymentIntent | null }).payment_intent);
  if (direct) {
    return direct;
  }

  const payments = await getStripeClient().invoicePayments.list({
    invoice: invoice.id,
    status: "paid",
    limit: 5,
  });
  for (const payment of payments.data) {
    const paymentIntentId = asId(payment.payment?.payment_intent ?? null);
    if (paymentIntentId) {
      return paymentIntentId;
    }
  }
  return null;
}

async function fulfillPaidPurchase(purchase: PurchaseRow, patch: Record<string, unknown>) {
  await updatePurchase(purchase.id, { status: "paid", ...patch });
  const paymentIntentId =
    typeof patch.stripe_payment_intent_id === "string" ? patch.stripe_payment_intent_id : purchase.stripe_payment_intent_id;
  await reconcileAdOptionProcessingFee(purchase, paymentIntentId);
  await onPurchaseReadyForDelivery({
    id: purchase.id,
    app_id: purchase.app_id,
    buyer_user_id: purchase.buyer_user_id,
    status: "paid",
  });
}

async function handleCheckoutSession(session: Stripe.Checkout.Session, outcome: "completed" | "async_succeeded" | "async_failed") {
  const purchase =
    (await findPurchase({ sessionId: session.id })) ??
    (await findPurchase({ id: session.client_reference_id }));

  if (!purchase) {
    return;
  }

  const subscriptionId = asId(session.subscription);
  const paymentIntentId = asId(session.payment_intent);
  const customerId = asId(session.customer);
  const patch = {
    stripe_checkout_session_id: session.id,
    stripe_subscription_id: subscriptionId,
    stripe_payment_intent_id: paymentIntentId,
    stripe_customer_id: customerId,
    buyer_email: session.customer_details?.email ?? session.customer_email ?? undefined,
  };

  if (outcome === "async_failed") {
    await updatePurchase(purchase.id, { ...patch, status: "failed" });
    return;
  }

  if (session.payment_status === "unpaid" && outcome === "completed") {
    await updatePurchase(purchase.id, { ...patch, status: "pending" });
    return;
  }

  if (session.payment_status === "paid" || session.payment_status === "no_payment_required" || outcome === "async_succeeded") {
    await fulfillPaidPurchase(purchase, patch);
  }
}

async function resolvePurchaseFromPaymentIntent(paymentIntentId: string | null) {
  if (!paymentIntentId) {
    return null;
  }

  const direct = await findPurchase({ paymentIntentId });
  if (direct) {
    return direct;
  }

  const stripe = getStripeClient();
  const payments = await stripe.invoicePayments.list({
    payment: { type: "payment_intent", payment_intent: paymentIntentId },
    status: "paid",
    limit: 10,
  });

  for (const payment of payments.data) {
    const invoiceId = asId(payment.invoice);
    if (!invoiceId) continue;
    const invoice = await stripe.invoices.retrieve(invoiceId);
    const subscriptionId =
      invoice.parent?.type === "subscription_details"
        ? asId(invoice.parent.subscription_details?.subscription)
        : asId((invoice as Stripe.Invoice & { subscription?: string | Stripe.Subscription | null }).subscription);
    if (subscriptionId) {
      const purchase = await findPurchase({ subscriptionId });
      if (purchase) {
        return purchase;
      }
    }
  }

  return null;
}

async function handleInvoicePaid(invoice: Stripe.Invoice) {
  const subscriptionId =
    invoice.parent?.type === "subscription_details"
      ? asId(invoice.parent.subscription_details?.subscription)
      : asId((invoice as Stripe.Invoice & { subscription?: string | Stripe.Subscription | null }).subscription);

  const purchase =
    (subscriptionId ? await findPurchase({ subscriptionId }) : null) ??
    (await findPurchase({ paymentIntentId: asId((invoice as Stripe.Invoice & { payment_intent?: string | Stripe.PaymentIntent | null }).payment_intent) }));

  if (!purchase) {
    return;
  }

  const amountCents = invoice.amount_paid ?? purchase.amount_cents;
  const percent = purchase.platform_fee_percent ?? 0;
  const feeCents = percent > 0 ? platformFeeCents(amountCents, Number(percent)) : 0;

  const paymentIntentId = await paymentIntentIdFromInvoice(invoice);

  await fulfillPaidPurchase(purchase, {
    stripe_invoice_id: invoice.id,
    stripe_subscription_id: subscriptionId ?? purchase.stripe_subscription_id,
    stripe_payment_intent_id: paymentIntentId,
    amount_cents: amountCents,
    platform_fee_cents: purchase.fee_plan === "ad_option" ? 0 : feeCents,
    creator_amount_cents: purchase.fee_plan === "ad_option" ? amountCents : amountCents - feeCents,
    current_period_end: invoice.period_end ? new Date(invoice.period_end * 1000).toISOString() : null,
  });
}

async function handleInvoiceFailed(invoice: Stripe.Invoice) {
  const subscriptionId =
    invoice.parent?.type === "subscription_details"
      ? asId(invoice.parent.subscription_details?.subscription)
      : asId((invoice as Stripe.Invoice & { subscription?: string | Stripe.Subscription | null }).subscription);
  if (!subscriptionId) {
    return;
  }
  const purchase = await findPurchase({ subscriptionId });
  if (!purchase) {
    return;
  }
  await updatePurchase(purchase.id, { status: "past_due", stripe_invoice_id: invoice.id });
}

async function handleSubscriptionChange(subscription: Stripe.Subscription) {
  const purchase = await findPurchase({ subscriptionId: subscription.id });
  if (!purchase) {
    return;
  }

  let status = purchase.status;
  if (subscription.status === "canceled" || subscription.status === "incomplete_expired") {
    status = "cancelled";
  } else if (subscription.status === "past_due" || subscription.status === "unpaid") {
    status = "past_due";
  } else if (subscription.status === "active" || subscription.status === "trialing") {
    status = "paid";
  }

  await updatePurchase(purchase.id, {
    status,
    cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
    current_period_end: subscription.items.data[0]?.current_period_end
      ? new Date(subscription.items.data[0].current_period_end * 1000).toISOString()
      : purchase.status === status
        ? undefined
        : null,
    stripe_customer_id: asId(subscription.customer),
  });
}

async function handleChargeRefunded(charge: Stripe.Charge) {
  const purchase = await resolvePurchaseFromPaymentIntent(asId(charge.payment_intent));
  if (!purchase) {
    return;
  }

  const refunded = charge.amount_refunded ?? 0;
  const fullyRefunded = Boolean(charge.refunded) || refunded >= (charge.amount ?? purchase.amount_cents);
  await updatePurchase(purchase.id, {
    refunded_cents: refunded,
    status: fullyRefunded ? "refunded" : "partially_refunded",
  });
}

async function handleDispute(dispute: Stripe.Dispute, closed: boolean) {
  const paymentIntentId = asId(dispute.payment_intent) ?? asId((await getStripeClient().charges.retrieve(asId(dispute.charge) ?? "")).payment_intent);
  const purchase = await resolvePurchaseFromPaymentIntent(paymentIntentId);
  if (!purchase) {
    return;
  }

  if (!closed) {
    await updatePurchase(purchase.id, { status: "disputed" });
    return;
  }

  if (dispute.status === "won" || dispute.status === "warning_closed") {
    await updatePurchase(purchase.id, { status: "paid" });
    return;
  }

  await updatePurchase(purchase.id, { status: "disputed" });
}

async function handleThinAccountEvent(accountId: string | null) {
  if (!accountId) {
    return;
  }
  await syncCreatorFromStripeAccountId(accountId);
}

export async function handlePlatformStripeEvent(event: Stripe.Event | Stripe.V2.Core.EventNotification | Record<string, unknown>) {
  const type = "type" in event ? String(event.type) : "";

  if (type.startsWith("v2.core.account")) {
    const related = "related_object" in event ? (event.related_object as { id?: string } | undefined) : undefined;
    await handleThinAccountEvent(related?.id ?? null);
    return;
  }

  const stripeEvent = event as Stripe.Event;

  switch (stripeEvent.type) {
    case "checkout.session.completed":
      await handleCheckoutSession(stripeEvent.data.object as Stripe.Checkout.Session, "completed");
      break;
    case "checkout.session.async_payment_succeeded":
      await handleCheckoutSession(stripeEvent.data.object as Stripe.Checkout.Session, "async_succeeded");
      break;
    case "checkout.session.async_payment_failed":
      await handleCheckoutSession(stripeEvent.data.object as Stripe.Checkout.Session, "async_failed");
      break;
    case "invoice.paid":
      await handleInvoicePaid(stripeEvent.data.object as Stripe.Invoice);
      break;
    case "invoice.payment_failed":
      await handleInvoiceFailed(stripeEvent.data.object as Stripe.Invoice);
      break;
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await handleSubscriptionChange(stripeEvent.data.object as Stripe.Subscription);
      break;
    case "charge.refunded":
      await handleChargeRefunded(stripeEvent.data.object as Stripe.Charge);
      break;
    case "charge.dispute.created":
    case "charge.dispute.updated":
      await handleDispute(stripeEvent.data.object as Stripe.Dispute, false);
      break;
    case "charge.dispute.closed":
      await handleDispute(stripeEvent.data.object as Stripe.Dispute, true);
      break;
    case "radar.early_fraud_warning.created":
      break;
    case "account.updated":
      await syncCreatorFromStripeAccount(stripeEvent.data.object as Stripe.Account);
      break;
    default:
      break;
  }
}

export async function handleConnectStripeEvent(event: Stripe.Event) {
  switch (event.type) {
    case "account.updated":
      await syncCreatorFromStripeAccount(event.data.object as Stripe.Account);
      break;
    case "capability.updated": {
      const capability = event.data.object as Stripe.Capability;
      if (capability.account) {
        const accountId = typeof capability.account === "string" ? capability.account : capability.account.id;
        await syncCreatorFromStripeAccountId(accountId);
      }
      break;
    }
    case "account.application.deauthorized": {
      const accountId = event.account;
      if (accountId) {
        await clearCreatorStripeAccount(accountId);
      }
      break;
    }
    default:
      break;
  }
}

export async function ingestStripeWebhook(input: {
  rawBody: string;
  signature: string;
  secrets: string[];
  scope: "platform" | "connect";
}) {
  const stripe = getStripeClient();
  let lastError: unknown;

  for (const secret of input.secrets) {
    if (!secret) continue;
    try {
      if (input.scope === "platform") {
        try {
          const event = stripe.webhooks.constructEvent(input.rawBody, input.signature, secret);
          return { kind: "snapshot" as const, event };
        } catch (snapshotError) {
          try {
            const notification = stripe.parseEventNotification(input.rawBody, input.signature, secret);
            return { kind: "thin" as const, event: notification };
          } catch {
            lastError = snapshotError;
          }
        }
      } else {
        const event = stripe.webhooks.constructEvent(input.rawBody, input.signature, secret);
        return { kind: "snapshot" as const, event };
      }
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Invalid signature");
}

export async function processVerifiedStripeEvent(
  event: { id: string; type: string },
  payload: unknown,
  handler: () => Promise<void>,
) {
  const store = createWebhookEventStore();
  const claim = await claimWebhookEvent(store, { id: event.id, type: event.type, payload });
  if (claim === "duplicate") {
    return { duplicate: true };
  }
  await processClaimedWebhookEvent(store, event.id, handler);
  return { duplicate: false };
}

export { dollarsToCents };
