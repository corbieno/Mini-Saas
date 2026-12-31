import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { generateLicenseKey, hashLicenseKey } from "@/lib/license-keys";
import { purchaseGrantsAccess } from "@/lib/delivery-access";
import { isMissingDeliveryRelation, type ListingDeliveryRecord } from "@/lib/listing-delivery";

export type DeliveryPurchase = {
  id: string;
  app_id: string;
  buyer_user_id: string;
  status: string;
};

export async function onPurchaseReadyForDelivery(purchase: DeliveryPurchase): Promise<void> {
  if (!purchaseGrantsAccess(purchase) || !isSupabaseAdminConfigured()) {
    return;
  }

  const admin = createSupabaseAdminClient();
  const { data: existing, error: existingError } = await admin
    .from("license_keys")
    .select("id")
    .eq("purchase_id", purchase.id)
    .maybeSingle();

  if (existingError) {
    if (!isMissingDeliveryRelation(existingError.message)) {
      console.warn("Failed to look up license key", existingError.message);
    }
    return;
  }

  if (existing) {
    return;
  }

  const licenseKey = generateLicenseKey();
  const { error } = await admin.from("license_keys").insert({
    purchase_id: purchase.id,
    app_id: purchase.app_id,
    buyer_user_id: purchase.buyer_user_id,
    license_key: licenseKey,
    license_key_hash: hashLicenseKey(licenseKey),
  });

  if (error && !isMissingDeliveryRelation(error.message)) {
    console.warn("Failed to issue license key", error.message);
  }
}

export async function loadListingDelivery(appId: string): Promise<ListingDeliveryRecord | null> {
  if (!isSupabaseAdminConfigured()) {
    return null;
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("listing_deliveries").select("*").eq("app_id", appId).maybeSingle();
  if (error) {
    if (!isMissingDeliveryRelation(error.message)) {
      console.warn("Failed to load listing delivery", error.message);
    }
    return null;
  }
  return (data as ListingDeliveryRecord | null) ?? null;
}
