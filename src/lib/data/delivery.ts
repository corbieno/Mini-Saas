import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMissingDeliveryRelation, type ListingDeliveryRecord } from "@/lib/listing-delivery";

export async function getOwnListingDelivery(appId: string): Promise<ListingDeliveryRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data, error } = await supabase.from("listing_deliveries").select("*").eq("app_id", appId).maybeSingle();
  if (error) {
    if (!isMissingDeliveryRelation(error.message)) {
      console.warn("Failed to load creator delivery", error.message);
    }
    return null;
  }
  return (data as ListingDeliveryRecord | null) ?? null;
}

export async function getBuyerDelivery(appId: string): Promise<ListingDeliveryRecord | null> {
  const { localFixtureSessionActive, LOCAL_FIXTURE_DELIVERY } = await import("@/lib/local-fixtures");
  if ((await localFixtureSessionActive()) && appId === LOCAL_FIXTURE_DELIVERY.app_id) {
    return LOCAL_FIXTURE_DELIVERY;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data, error } = await supabase.from("listing_deliveries").select("*").eq("app_id", appId).maybeSingle();
  if (error) {
    if (!isMissingDeliveryRelation(error.message)) {
      console.warn("Failed to load buyer delivery", error.message);
    }
    return null;
  }
  return (data as ListingDeliveryRecord | null) ?? null;
}

export async function getBuyerLicenseKey(purchaseId: string): Promise<string | null> {
  const { localFixtureSessionActive, LOCAL_FIXTURE_PURCHASE } = await import("@/lib/local-fixtures");
  if ((await localFixtureSessionActive()) && purchaseId === LOCAL_FIXTURE_PURCHASE.id) {
    return "ms_local_preview_key";
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("license_keys")
    .select("license_key")
    .eq("purchase_id", purchaseId)
    .maybeSingle();

  if (error) {
    if (!isMissingDeliveryRelation(error.message)) {
      console.warn("Failed to load license key", error.message);
    }
    return null;
  }

  return (data as { license_key?: string } | null)?.license_key ?? null;
}
