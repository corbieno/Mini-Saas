import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isStripeConfigured } from "@/lib/env";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { syncCreatorFromStripeAccountId } from "@/lib/data/stripe-connect";
import type { Creator, CreatorMetrics, Install, Payout } from "@/lib/types";

const EMPTY_METRICS: CreatorMetrics = {
  mrr: 0,
  active_installs: 0,
  cancelled_installs: 0,
  churn_rate: 0,
  apps_count: 0,
  next_payout: null,
};

export async function getAuthUser() {
  const { localFixtureSessionActive, localFixtureUser } = await import("@/lib/local-fixtures");
  if (await localFixtureSessionActive()) {
    return localFixtureUser();
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return null;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user;
}

export async function getCreatorForUser(userId: string): Promise<Creator | null> {
  const { localFixtureSessionActive, LOCAL_FIXTURE_LISTING, localFixtureUser } = await import("@/lib/local-fixtures");
  if ((await localFixtureSessionActive()) && userId === localFixtureUser().id) {
    return {
      id: LOCAL_FIXTURE_LISTING.creator_id ?? "",
      user_id: userId,
      workspace_name: LOCAL_FIXTURE_LISTING.creator_name ?? "Local Preview Studio",
      contact_email: "buyer@example.test",
      status: "active",
      country: "US",
      stripe_account_id: null,
      charges_enabled: false,
      payouts_enabled: false,
      details_submitted: true,
      transfers_enabled: false,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase.from("creators").select("*").eq("user_id", userId).maybeSingle();
  if (error) {
    console.warn("Failed to load creator", error.message);
    return null;
  }

  return (data as Creator | null) ?? null;
}

export async function ensureCreatorForUser(user: User): Promise<Creator | null> {
  const existing = await getCreatorForUser(user.id);
  if (existing) {
    return existing;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return null;
  }

  const workspaceName =
    (typeof user.user_metadata?.workspace_name === "string" && user.user_metadata.workspace_name) ||
    user.email?.split("@")[0] ||
    "Studio";

  const { data, error } = await supabase
    .from("creators")
    .insert({
      user_id: user.id,
      workspace_name: workspaceName,
      contact_email: user.email ?? "",
      status: "pending",
    })
    .select("*")
    .single();

  if (error) {
    console.warn("Failed to create creator profile", error.message);
    return getCreatorForUser(user.id);
  }

  return data as Creator;
}

export async function refreshCreatorStripeStatus(creator: Creator): Promise<Creator> {
  if (!creator.stripe_account_id || !isStripeConfigured()) {
    return creator;
  }

  try {
    if (isSupabaseAdminConfigured()) {
      await syncCreatorFromStripeAccountId(creator.stripe_account_id);
    }
    const refreshed = await getCreatorForUser(creator.user_id ?? "");
    return refreshed ?? creator;
  } catch (error) {
    console.warn("Stripe account sync failed", error);
    return creator;
  }
}

export async function getCreatorMetrics(): Promise<CreatorMetrics> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return EMPTY_METRICS;
  }

  const { data, error } = await supabase.rpc("creator_metrics");
  if (error) {
    console.warn("Failed to load creator metrics", error.message);
    return EMPTY_METRICS;
  }

  const metrics = (data ?? {}) as Partial<CreatorMetrics>;
  return {
    ...EMPTY_METRICS,
    ...metrics,
    mrr: Number(metrics.mrr ?? 0),
    active_installs: Number(metrics.active_installs ?? 0),
    cancelled_installs: Number(metrics.cancelled_installs ?? 0),
    churn_rate: Number(metrics.churn_rate ?? 0),
    apps_count: Number(metrics.apps_count ?? 0),
  };
}

export async function listCreatorInstalls(creatorId: string): Promise<Install[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return [];
  }

  const { data: apps, error: appsError } = await supabase.from("apps").select("id").eq("creator_id", creatorId);
  if (appsError) {
    console.warn("Failed to load creator apps for installs", appsError.message);
    return [];
  }

  const appIds = (apps ?? []).map((app) => app.id);
  if (appIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from("installs")
    .select("id, app_id, buyer_company, buyer_email, plan, status, renewal_date, created_at, apps ( title, slug )")
    .in("app_id", appIds)
    .order("created_at", { ascending: false })
    .limit(12);

  if (error) {
    console.warn("Failed to load installs", error.message);
    return [];
  }

  return (data ?? []) as Install[];
}

export async function listCreatorPayouts(creatorId: string): Promise<Payout[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("payouts")
    .select("*")
    .eq("creator_id", creatorId)
    .order("payout_date", { ascending: false })
    .limit(8);

  if (error) {
    console.warn("Failed to load payouts", error.message);
    return [];
  }

  return ((data ?? []) as Payout[]).map((payout) => ({
    ...payout,
    amount: Number(payout.amount),
  }));
}

export function installAppTitle(install: Install) {
  if (!install.apps) {
    return "App";
  }

  return Array.isArray(install.apps) ? install.apps[0]?.title ?? "App" : install.apps.title;
}
