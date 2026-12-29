import Stripe from "stripe";

export const STRIPE_API_VERSION = "2026-12-16.endive" as const;

let cachedStripe: Stripe | null = null;

export function getStripeClient() {
  const secretKey = process.env.STRIPE_SECRET_KEY;

  if (!secretKey) {
    throw new Error("Missing STRIPE_SECRET_KEY");
  }

  if (!cachedStripe) {
    cachedStripe = new Stripe(secretKey, {
      apiVersion: STRIPE_API_VERSION,
      appInfo: {
        name: "Mini SaaS",
      },
    });
  }

  return cachedStripe;
}

export function recipientTransfersActive(account: {
  configuration?: {
    recipient?: {
      capabilities?: {
        stripe_balance?: {
          stripe_transfers?: { status?: string | null } | null;
        } | null;
      } | null;
    } | null;
  } | null;
}) {
  return account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status === "active";
}

export function creatorStatusFromStripeAccount(account: Stripe.Account) {
  if (account.payouts_enabled && account.details_submitted) {
    return "active";
  }

  if (account.details_submitted || account.payouts_enabled) {
    return "onboarding";
  }

  return "pending";
}

export function stripeFieldsFromAccount(account: Stripe.Account) {
  const transfersEnabled = Boolean(account.payouts_enabled);
  return {
    stripe_account_id: account.id,
    charges_enabled: Boolean(account.charges_enabled),
    payouts_enabled: Boolean(account.payouts_enabled),
    details_submitted: Boolean(account.details_submitted),
    transfers_enabled: transfersEnabled,
    status: creatorStatusFromStripeAccount(account),
  };
}

export function stripeFieldsFromV2Account(account: {
  id: string;
  configuration?: {
    recipient?: {
      capabilities?: {
        stripe_balance?: {
          payouts?: { status?: string | null } | null;
          stripe_transfers?: { status?: string | null } | null;
        } | null;
      } | null;
    } | null;
    merchant?: {
      capabilities?: {
        card_payments?: { status?: string | null } | null;
      } | null;
    } | null;
  } | null;
}) {
  const transfersEnabled = recipientTransfersActive(account);
  const payoutsEnabled = account.configuration?.recipient?.capabilities?.stripe_balance?.payouts?.status === "active";
  const chargesEnabled = account.configuration?.merchant?.capabilities?.card_payments?.status === "active";

  return {
    stripe_account_id: account.id,
    charges_enabled: Boolean(chargesEnabled),
    payouts_enabled: Boolean(payoutsEnabled || transfersEnabled),
    details_submitted: transfersEnabled || payoutsEnabled,
    transfers_enabled: transfersEnabled,
    status: transfersEnabled ? "active" : "onboarding",
  };
}

export function checkoutIntegrationIdentifier() {
  const alphabet = "abcdefghijklmnopqrstuvwxyz";
  let suffix = "";
  for (let i = 0; i < 8; i += 1) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `minisaas_hosted_checkout_${suffix}`;
}
