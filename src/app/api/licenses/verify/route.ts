import { NextResponse } from "next/server";
import { purchaseGrantsAccess } from "@/lib/delivery-access";
import { hashLicenseKey } from "@/lib/license-keys";
import { isMissingDeliveryRelation } from "@/lib/listing-delivery";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 20;
const attempts = new Map<string, { count: number; resetAt: number }>();

function clientKey(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

function allow(request: Request) {
  const key = clientKey(request);
  const now = Date.now();
  const current = attempts.get(key);
  if (!current || current.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  current.count += 1;
  return current.count <= MAX_ATTEMPTS;
}

function invalid() {
  return NextResponse.json({ valid: false });
}

export async function POST(request: Request) {
  if (!allow(request)) {
    return NextResponse.json({ valid: false, error: "Too many requests" }, { status: 429 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return invalid();
  }

  const licenseKey = typeof body.license_key === "string" ? body.license_key.trim() : "";
  const appId = typeof body.app_id === "string" ? body.app_id.trim() : "";
  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  if (!licenseKey || (!appId && !slug)) {
    return invalid();
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ valid: false, error: "License checks aren't available yet." }, { status: 503 });
  }

  const admin = createSupabaseAdminClient();
  let resolvedAppId = appId;
  if (!resolvedAppId && slug) {
    const { data: app } = await admin.from("apps").select("id").eq("slug", slug).maybeSingle();
    resolvedAppId = (app as { id?: string } | null)?.id ?? "";
  }
  if (!resolvedAppId) {
    return invalid();
  }

  const { data: license, error } = await admin
    .from("license_keys")
    .select("app_id, purchase_id")
    .eq("license_key_hash", hashLicenseKey(licenseKey))
    .maybeSingle();

  if (error) {
    if (isMissingDeliveryRelation(error.message)) {
      return NextResponse.json({ valid: false, error: "License checks aren't available yet." }, { status: 503 });
    }
    return invalid();
  }

  const row = license as { app_id: string; purchase_id: string } | null;
  if (!row || row.app_id !== resolvedAppId) {
    return invalid();
  }

  const { data: purchase } = await admin.from("purchases").select("status, app_id").eq("id", row.purchase_id).maybeSingle();
  const purchaseRow = purchase as { status: string; app_id: string } | null;
  if (!purchaseRow || purchaseRow.app_id !== resolvedAppId || !purchaseGrantsAccess(purchaseRow)) {
    return NextResponse.json({ valid: false, app_id: resolvedAppId, status: purchaseRow?.status ?? "missing" });
  }

  return NextResponse.json({
    valid: true,
    app_id: resolvedAppId,
    status: purchaseRow.status,
  });
}
