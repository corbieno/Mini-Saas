import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ManageSubscriptionButton } from "@/components/marketplace/manage-subscription-button";
import { Button } from "@/components/ui/button";
import { getAuthUser } from "@/lib/data/creators";
import { getPurchaseForBuyer, purchaseAppSlug, purchaseAppTitle } from "@/lib/data/purchases";
import { getBuyerDelivery, getBuyerLicenseKey } from "@/lib/data/delivery";
import { accessDeniedReason, purchaseGrantsAccess } from "@/lib/delivery-access";
import { onPurchaseReadyForDelivery } from "@/lib/delivery";
import { formatUsd } from "@/lib/format";
import { PurchaseDelivery } from "@/components/marketplace/purchase-delivery";

export const dynamic = "force-dynamic";

function statusCopy(status: string) {
  switch (status) {
    case "paid":
      return "Payment confirmed.";
    case "pending":
      return "Payment is still confirming. This page updates after Stripe notifies Mini SaaS.";
    case "past_due":
      return "A renewal payment failed. Update the payment method to keep the subscription.";
    case "cancelled":
      return "This subscription is cancelled.";
    case "refunded":
      return "This purchase was refunded.";
    case "partially_refunded":
      return "This purchase was partially refunded.";
    case "disputed":
      return "This payment is disputed.";
    case "failed":
      return "Payment failed.";
    default:
      return status;
  }
}

export default async function PurchaseConfirmationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getAuthUser();
  const { id } = await params;
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/purchases/${id}`)}`);
  }

  const purchase = await getPurchaseForBuyer(id, user.id);
  if (!purchase) {
    notFound();
  }

  const slug = purchaseAppSlug(purchase);
  if (purchaseGrantsAccess(purchase)) {
    await onPurchaseReadyForDelivery({
      id: purchase.id,
      app_id: purchase.app_id,
      buyer_user_id: purchase.buyer_user_id,
      status: purchase.status,
    });
  }
  const delivery = purchaseGrantsAccess(purchase) ? await getBuyerDelivery(purchase.app_id) : null;
  const licenseKey = purchaseGrantsAccess(purchase) ? await getBuyerLicenseKey(purchase.id) : null;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pb-16 pt-8">
      <div>
        <p className="text-sm uppercase tracking-wide text-muted-foreground">Purchase</p>
        <h1 className="text-3xl font-semibold text-foreground">{purchaseAppTitle(purchase)}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{statusCopy(purchase.status)}</p>
      </div>
      <dl className="grid gap-3 rounded-2xl border border-border p-5 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Status</dt>
          <dd className="font-medium text-foreground">{purchase.status}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Amount</dt>
          <dd>{formatUsd(purchase.amount_cents / 100, "$0")}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Plan</dt>
          <dd>{purchase.pricing_model}</dd>
        </div>
        {purchase.cancel_at_period_end ? (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Cancellation</dt>
            <dd>Cancels at the end of the current period</dd>
          </div>
        ) : null}
      </dl>
      <PurchaseDelivery
        purchaseId={purchase.id}
        delivery={delivery}
        licenseKey={licenseKey}
        accessReason={accessDeniedReason(purchase)}
      />
      <div className="flex flex-wrap gap-2">
        {purchase.pricing_model === "subscription" && purchase.stripe_customer_id ? (
          <ManageSubscriptionButton purchaseId={purchase.id} />
        ) : null}
        {slug ? (
          <Button variant="outline" asChild>
            <Link href={`/apps/${slug}`}>Back to listing</Link>
          </Button>
        ) : null}
        <Button variant="ghost" asChild>
          <Link href="/purchases">All purchases</Link>
        </Button>
      </div>
    </main>
  );
}
