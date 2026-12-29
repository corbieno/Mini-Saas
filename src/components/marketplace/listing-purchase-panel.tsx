import { BuyListingButton } from "@/components/marketplace/buy-listing-button";
import { Button } from "@/components/ui/button";
import { listingCheckoutEligibility, type CreatorForCheckout, type ListingForCheckout } from "@/lib/checkout-eligibility";
import { isPaymentsConfigured } from "@/lib/env";
import { formatAppPrice } from "@/lib/format";
import { getAuthUser } from "@/lib/data/creators";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import Link from "next/link";

async function loadCreatorForCheckout(creatorId: string | null): Promise<CreatorForCheckout> {
  if (!creatorId || !isSupabaseAdminConfigured()) {
    return null;
  }

  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("creators")
    .select("id, stripe_account_id, transfers_enabled, payouts_enabled")
    .eq("id", creatorId)
    .maybeSingle();

  return (data as CreatorForCheckout) ?? null;
}

export async function ListingPurchasePanel({ listing }: { listing: ListingForCheckout & { slug: string; pricing_model: string; price: number | null } }) {
  const user = await getAuthUser();
  const creator = await loadCreatorForCheckout(listing.creator_id);
  const eligibility = listingCheckoutEligibility({
    listing,
    creator,
    paymentsConfigured: isPaymentsConfigured() || listing.price === 0 || listing.pricing_model === "free",
  });

  const priceLabel = formatAppPrice(listing.price, listing.pricing_model);
  const buyLabel =
    listing.pricing_model === "one_time" ? "Buy this app" : listing.price === 0 || listing.pricing_model === "free" ? "Get this app" : "Subscribe";

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-border bg-muted/40 p-6">
      <div>
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Starting at</p>
        <p className="text-3xl font-semibold text-foreground">{priceLabel}</p>
      </div>
      {eligibility.kind === "paid" || eligibility.kind === "free" ? (
        <BuyListingButton slug={listing.slug} label={buyLabel} signedIn={Boolean(user)} />
      ) : eligibility.kind === "payments_unavailable" ? (
        <div className="max-w-sm text-right">
          <Button size="lg" disabled>
            {buyLabel}
          </Button>
          <p className="mt-2 text-sm text-muted-foreground">{eligibility.reason}</p>
        </div>
      ) : (
        <div className="max-w-sm text-right">
          <p className="text-sm font-medium text-foreground">Not available to buy yet</p>
          <p className="mt-1 text-sm text-muted-foreground">{eligibility.reason}</p>
          {!user ? (
            <Button variant="outline" className="mt-3" asChild>
              <Link href={`/login?next=${encodeURIComponent(`/apps/${listing.slug}`)}`}>Sign in</Link>
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}
