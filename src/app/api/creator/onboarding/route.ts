import { NextResponse } from "next/server";
import { ensureCreatorForUser, getAuthUser, getCreatorForUser, refreshCreatorStripeStatus } from "@/lib/data/creators";
import { createConnectAccountLink, createMarketplaceRecipientAccount } from "@/lib/data/stripe-connect";
import { getSiteUrl, isStripeConfigured } from "@/lib/env";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function loadCreator() {
  const user = await getAuthUser();
  if (!user) {
    return { user: null, creator: null };
  }

  const creator = (await getCreatorForUser(user.id)) ?? (await ensureCreatorForUser(user));
  return { user, creator };
}

export async function GET() {
  const { user, creator } = await loadCreator();
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  if (!creator) {
    return NextResponse.json({ error: "Could not load creator profile" }, { status: 500 });
  }

  const synced = await refreshCreatorStripeStatus(creator);
  return NextResponse.json({ creator: synced });
}

export async function POST(request: Request) {
  const { user, creator } = await loadCreator();
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  if (!creator) {
    return NextResponse.json({ error: "Could not load creator profile" }, { status: 500 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const workspaceName =
    typeof body.workspace_name === "string" && body.workspace_name.trim()
      ? body.workspace_name.trim()
      : creator.workspace_name;
  const contactEmail =
    typeof body.contact_email === "string" && body.contact_email.trim()
      ? body.contact_email.trim()
      : creator.contact_email || user.email || "";
  const country =
    typeof body.country === "string" && body.country.trim()
      ? body.country.trim().toUpperCase()
      : creator.country;
  const connect = body.connect !== false;

  if (connect && !workspaceName) {
    return NextResponse.json({ error: "Workspace name is required" }, { status: 400 });
  }

  const { data: updated, error: updateError } = await supabase
    .from("creators")
    .update({
      workspace_name: workspaceName,
      contact_email: contactEmail,
      country,
    })
    .eq("id", creator.id)
    .select("*")
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  if (!connect) {
    return NextResponse.json({ creator: updated, url: null });
  }

  if (!isStripeConfigured()) {
    return NextResponse.json({ error: "Payments aren't available yet." }, { status: 503 });
  }

  if (!country) {
    return NextResponse.json({ error: "Business country is required before connecting Stripe" }, { status: 400 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Payments aren't available yet." }, { status: 503 });
  }

  try {
    let accountId = updated.stripe_account_id as string | null;
    const admin = createSupabaseAdminClient();

    if (!accountId) {
      const account = await createMarketplaceRecipientAccount({
        country,
        email: contactEmail,
        displayName: workspaceName,
        creatorId: updated.id,
        userId: user.id,
      });
      accountId = account.id;

      const { error: stripeUpdateError } = await admin
        .from("creators")
        .update({
          stripe_account_id: accountId,
          status: "onboarding",
        })
        .eq("id", updated.id);

      if (stripeUpdateError) {
        return NextResponse.json({ error: "Could not save the Stripe account." }, { status: 400 });
      }
    }

    const siteUrl = getSiteUrl(request);
    const synced = await refreshCreatorStripeStatus({ ...creator, stripe_account_id: accountId });
    const url = await createConnectAccountLink({
      accountId,
      refreshUrl: `${siteUrl}/onboarding?stripe=refresh`,
      returnUrl: `${siteUrl}/onboarding?stripe=return`,
      dashboard: Boolean(synced.transfers_enabled || synced.payouts_enabled),
    });

    return NextResponse.json({
      url,
      creator: { ...updated, stripe_account_id: accountId, status: "onboarding" },
    });
  } catch (error) {
    console.error("Connect onboarding failed", error);
    return NextResponse.json({ error: "Unable to start Stripe Connect onboarding" }, { status: 400 });
  }
}
