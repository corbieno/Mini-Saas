import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getAuthUser } from "@/lib/data/creators";
import { getPurchaseBySessionForBuyer } from "@/lib/data/purchases";
import { isStripeConfigured } from "@/lib/env";
import { getStripeClient } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export default async function CheckoutCompletePage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const user = await getAuthUser();
  const { session_id: sessionId } = await searchParams;
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/purchases/complete?session_id=${sessionId ?? ""}`)}`);
  }

  if (!sessionId) {
    redirect("/purchases");
  }

  const purchase = await getPurchaseBySessionForBuyer(sessionId, user.id);
  if (purchase) {
    redirect(`/purchases/${purchase.id}`);
  }

  let stripeStatus: string | null = null;
  if (isStripeConfigured()) {
    try {
      const session = await getStripeClient().checkout.sessions.retrieve(sessionId);
      stripeStatus = session.payment_status;
    } catch {
      stripeStatus = null;
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pb-16 pt-8">
      <h1 className="text-3xl font-semibold text-foreground">Confirming your purchase</h1>
      <p className="text-sm text-muted-foreground">
        {stripeStatus === "paid"
          ? "Stripe received the payment. Mini SaaS is recording it from the webhook."
          : "Payment is still confirming. This page does not grant access by itself."}
      </p>
      <p className="text-sm text-muted-foreground">App delivery is not part of this checkout yet.</p>
      <Button variant="outline" asChild>
        <Link href="/purchases">View purchases</Link>
      </Button>
    </main>
  );
}
