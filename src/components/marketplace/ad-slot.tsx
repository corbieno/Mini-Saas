import { cookies } from "next/headers";
import { getAdProviderConfig, listingShowsAds } from "@/lib/ads/config";
import { AD_CONSENT_COOKIE, adsMayLoad, parseAdConsent } from "@/lib/ads/consent";
import { AdConsentBanner } from "@/components/marketplace/ad-consent-banner";

export async function ListingAdSlot({ feePlan }: { feePlan: string | null | undefined }) {
  if (!listingShowsAds(feePlan)) {
    return null;
  }

  const provider = getAdProviderConfig();
  if (!provider) {
    return null;
  }

  const cookieStore = await cookies();
  const consent = parseAdConsent(cookieStore.get(AD_CONSENT_COOKIE)?.value);
  const canLoad = adsMayLoad({ requiresConsent: provider.requiresConsent, consent });

  return (
    <aside className="rounded-2xl border border-border bg-muted/30 p-4" aria-label="Advertisement">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Advertisement</p>
      {provider.requiresConsent && consent !== "granted" ? <AdConsentBanner /> : null}
      {canLoad && provider.developmentOnly ? (
        <div className="mt-3 rounded-xl border border-dashed border-border bg-background px-4 py-8 text-center text-sm text-muted-foreground">
          Development placeholder ad. No third-party ad script is loaded.
        </div>
      ) : null}
      {canLoad && provider.scriptSrc ? (
        <div className="mt-3 text-sm text-muted-foreground" data-ad-slot={provider.slotId ?? undefined}>
          Advertisement
        </div>
      ) : null}
      {!canLoad ? (
        <p className="mt-3 text-sm text-muted-foreground">Ads stay off until you allow advertising cookies.</p>
      ) : null}
    </aside>
  );
}
