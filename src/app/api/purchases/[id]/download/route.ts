import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/data/creators";
import { getPurchaseForBuyer } from "@/lib/data/purchases";
import { purchaseGrantsAccess } from "@/lib/delivery-access";
import { DELIVERY_SIGNED_URL_TTL_SECONDS, LISTING_DELIVERIES_BUCKET, isMissingDeliveryRelation } from "@/lib/listing-delivery";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await context.params;
  const purchase = await getPurchaseForBuyer(id, user.id);
  if (!purchase) {
    return NextResponse.json({ error: "Purchase not found" }, { status: 404 });
  }
  if (!purchaseGrantsAccess(purchase)) {
    return NextResponse.json({ error: "This purchase does not include access." }, { status: 403 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Delivery isn't available yet." }, { status: 503 });
  }

  const admin = createSupabaseAdminClient();
  const { data: delivery, error } = await admin
    .from("listing_deliveries")
    .select("file_enabled, file_path, file_name")
    .eq("app_id", purchase.app_id)
    .maybeSingle();

  if (error) {
    const status = isMissingDeliveryRelation(error.message) ? 503 : 400;
    return NextResponse.json({ error: status === 503 ? "Delivery isn't available yet." : error.message }, { status });
  }

  const filePath = (delivery as { file_enabled?: boolean; file_path?: string | null; file_name?: string | null } | null)?.file_path;
  if (!delivery || !(delivery as { file_enabled?: boolean }).file_enabled || !filePath) {
    return NextResponse.json({ error: "This listing does not include a downloadable file." }, { status: 404 });
  }

  const { data: signed, error: signError } = await admin.storage
    .from(LISTING_DELIVERIES_BUCKET)
    .createSignedUrl(filePath, DELIVERY_SIGNED_URL_TTL_SECONDS);

  if (signError || !signed?.signedUrl) {
    return NextResponse.json({ error: "Could not create a download link." }, { status: 503 });
  }

  return NextResponse.json({
    url: signed.signedUrl,
    file_name: (delivery as { file_name?: string | null }).file_name ?? "download",
    expires_in: DELIVERY_SIGNED_URL_TTL_SECONDS,
  });
}
