import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthUser } from "@/lib/data/creators";
import { listBuyerPurchases, purchaseAppSlug, purchaseAppTitle } from "@/lib/data/purchases";
import { formatUsd } from "@/lib/format";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function BuyerPurchasesPage() {
  const user = await getAuthUser();
  if (!user) {
    redirect("/login?next=/purchases");
  }

  const purchases = await listBuyerPurchases(user.id);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pb-16 pt-8">
      <div>
        <p className="text-sm uppercase tracking-wide text-muted-foreground">Purchases</p>
        <h1 className="text-3xl font-semibold text-foreground">Your purchases</h1>
      </div>
      {purchases.length === 0 ? (
        <p className="text-sm text-muted-foreground">You have not bought a listing yet.</p>
      ) : (
        <ul className="space-y-3">
          {purchases.map((purchase) => {
            const slug = purchaseAppSlug(purchase);
            return (
              <li key={purchase.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border p-4">
                <div>
                  <p className="font-medium text-foreground">{purchaseAppTitle(purchase)}</p>
                  <p className="text-xs text-muted-foreground">
                    {purchase.status} · {formatUsd(purchase.amount_cents / 100, "$0")}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/purchases/${purchase.id}`}>View</Link>
                  </Button>
                  {slug ? (
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/apps/${slug}`}>Listing</Link>
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
