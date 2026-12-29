import type Stripe from "stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripeClient, stripeFieldsFromAccount, stripeFieldsFromV2Account } from "@/lib/stripe";

const V2_INCLUDE = ["configuration.recipient", "configuration.merchant", "identity", "requirements"] as const;

export async function retrieveConnectedAccount(accountId: string) {
  const stripe = getStripeClient();
  try {
    const account = await stripe.v2.core.accounts.retrieve(accountId, {
      include: [...V2_INCLUDE],
    });
    return { version: "v2" as const, account };
  } catch {
    const account = await stripe.accounts.retrieve(accountId);
    return { version: "v1" as const, account };
  }
}

export async function syncCreatorFromStripeAccountId(accountId: string) {
  const retrieved = await retrieveConnectedAccount(accountId);
  if (retrieved.version === "v2") {
    await syncCreatorFromV2Account(retrieved.account);
    return;
  }
  await syncCreatorFromStripeAccount(retrieved.account);
}

export async function syncCreatorFromV2Account(account: {
  id: string;
  metadata?: Record<string, string> | null;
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
  const admin = createSupabaseAdminClient();
  const fields = stripeFieldsFromV2Account(account);
  const creatorId = typeof account.metadata?.creator_id === "string" ? account.metadata.creator_id : null;

  if (creatorId) {
    const { error } = await admin.from("creators").update(fields).eq("id", creatorId);
    if (!error) {
      return;
    }
  }

  await admin.from("creators").update(fields).eq("stripe_account_id", account.id);
}

export async function syncCreatorFromStripeAccount(account: Stripe.Account) {
  const admin = createSupabaseAdminClient();
  const fields = stripeFieldsFromAccount(account);
  const creatorId = typeof account.metadata?.creator_id === "string" ? account.metadata.creator_id : null;

  if (creatorId) {
    const { error } = await admin.from("creators").update(fields).eq("id", creatorId);
    if (!error) {
      return;
    }
  }

  await admin.from("creators").update(fields).eq("stripe_account_id", account.id);
}

export async function clearCreatorStripeAccount(accountId: string) {
  const admin = createSupabaseAdminClient();
  await admin
    .from("creators")
    .update({
      stripe_account_id: null,
      charges_enabled: false,
      payouts_enabled: false,
      details_submitted: false,
      transfers_enabled: false,
      status: "pending",
    })
    .eq("stripe_account_id", accountId);
}

export async function createMarketplaceRecipientAccount(input: {
  country: string;
  email: string;
  displayName: string;
  creatorId: string;
  userId: string;
}) {
  const stripe = getStripeClient();
  return stripe.v2.core.accounts.create({
    contact_email: input.email,
    display_name: input.displayName,
    dashboard: "express",
    identity: {
      country: input.country.toLowerCase(),
    },
    defaults: {
      responsibilities: {
        fees_collector: "application",
        losses_collector: "application",
      },
    },
    configuration: {
      recipient: {
        capabilities: {
          stripe_balance: {
            stripe_transfers: {
              requested: true,
            },
          },
        },
      },
    },
    metadata: {
      creator_id: input.creatorId,
      user_id: input.userId,
    },
    include: ["configuration.recipient", "identity", "requirements"],
  });
}

export async function createConnectAccountLink(input: {
  accountId: string;
  refreshUrl: string;
  returnUrl: string;
  dashboard?: boolean;
}) {
  const stripe = getStripeClient();
  try {
    if (input.dashboard) {
      const link = await stripe.v2.core.accountLinks.create({
        account: input.accountId,
        use_case: {
          type: "account_dashboard",
          account_dashboard: {
            refresh_url: input.refreshUrl,
          },
        },
      });
      return link.url;
    }

    const link = await stripe.v2.core.accountLinks.create({
      account: input.accountId,
      use_case: {
        type: "account_onboarding",
        account_onboarding: {
          collection_options: { fields: "eventually_due" },
          refresh_url: input.refreshUrl,
          return_url: input.returnUrl,
        },
      },
    });
    return link.url;
  } catch {
    const link = await stripe.accountLinks.create({
      account: input.accountId,
      refresh_url: input.refreshUrl,
      return_url: input.returnUrl,
      type: input.dashboard ? "account_onboarding" : "account_onboarding",
    });
    return link.url;
  }
}
