import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Purchase } from "@/lib/types";

const PURCHASE_SELECT = `
  id,
  buyer_user_id,
  buyer_email,
  app_id,
  creator_id,
  pricing_model,
  fee_plan,
  status,
  amount_cents,
  platform_fee_cents,
  processing_fee_cents,
  creator_amount_cents,
  platform_fee_percent,
  currency,
  stripe_checkout_session_id,
  stripe_payment_intent_id,
  stripe_subscription_id,
  stripe_customer_id,
  stripe_invoice_id,
  current_period_end,
  cancel_at_period_end,
  refunded_cents,
  created_at,
  updated_at,
  apps ( title, slug )
`;

export async function getPurchaseForBuyer(purchaseId: string, buyerUserId: string): Promise<Purchase | null> {
  const { localFixtureSessionActive, LOCAL_FIXTURE_PURCHASE } = await import("@/lib/local-fixtures");
  if ((await localFixtureSessionActive()) && purchaseId === LOCAL_FIXTURE_PURCHASE.id && buyerUserId === LOCAL_FIXTURE_PURCHASE.buyer_user_id) {
    return LOCAL_FIXTURE_PURCHASE;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from("purchases")
    .select(PURCHASE_SELECT)
    .eq("id", purchaseId)
    .eq("buyer_user_id", buyerUserId)
    .maybeSingle();

  if (error) {
    console.warn("Failed to load purchase", error.message);
    return null;
  }

  return (data as Purchase | null) ?? null;
}

export async function getPurchaseBySessionForBuyer(sessionId: string, buyerUserId: string): Promise<Purchase | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from("purchases")
    .select(PURCHASE_SELECT)
    .eq("stripe_checkout_session_id", sessionId)
    .eq("buyer_user_id", buyerUserId)
    .maybeSingle();

  if (error) {
    console.warn("Failed to load purchase by session", error.message);
    return null;
  }

  return (data as Purchase | null) ?? null;
}

export async function listBuyerPurchases(buyerUserId: string): Promise<Purchase[]> {
  const { localFixtureSessionActive, LOCAL_FIXTURE_PURCHASE } = await import("@/lib/local-fixtures");
  if ((await localFixtureSessionActive()) && buyerUserId === LOCAL_FIXTURE_PURCHASE.buyer_user_id) {
    return [LOCAL_FIXTURE_PURCHASE];
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("purchases")
    .select(PURCHASE_SELECT)
    .eq("buyer_user_id", buyerUserId)
    .order("created_at", { ascending: false });

  if (error) {
    console.warn("Failed to list purchases", error.message);
    return [];
  }

  return (data ?? []) as Purchase[];
}

export async function listCreatorPurchases(creatorId: string): Promise<Purchase[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("purchases")
    .select(PURCHASE_SELECT)
    .eq("creator_id", creatorId)
    .order("created_at", { ascending: false })
    .limit(12);

  if (error) {
    console.warn("Failed to load creator purchases", error.message);
    return [];
  }

  return (data ?? []) as Purchase[];
}

export async function findActivePurchase(buyerUserId: string, appId: string): Promise<Purchase | null> {
  if (!isSupabaseAdminConfigured()) {
    return null;
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("purchases")
    .select(PURCHASE_SELECT)
    .eq("buyer_user_id", buyerUserId)
    .eq("app_id", appId)
    .in("status", ["pending", "paid", "past_due"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.warn("Failed to look up existing purchase", error.message);
    return null;
  }

  return (data as Purchase | null) ?? null;
}

export function purchaseAppTitle(purchase: Purchase) {
  if (!purchase.apps) {
    return "App";
  }
  return Array.isArray(purchase.apps) ? purchase.apps[0]?.title ?? "App" : purchase.apps.title;
}

export function purchaseAppSlug(purchase: Purchase) {
  if (!purchase.apps) {
    return null;
  }
  return Array.isArray(purchase.apps) ? purchase.apps[0]?.slug ?? null : purchase.apps.slug;
}
