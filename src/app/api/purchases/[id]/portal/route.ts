import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/data/creators";
import { getPurchaseForBuyer } from "@/lib/data/purchases";
import { getSiteUrl, isStripeConfigured } from "@/lib/env";
import { getStripeClient } from "@/lib/stripe";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await context.params;
  const purchase = await getPurchaseForBuyer(id, user.id);
  if (!purchase) {
    return NextResponse.json({ error: "Purchase not found" }, { status: 404 });
  }

  if (purchase.pricing_model !== "subscription" || !purchase.stripe_customer_id) {
    return NextResponse.json({ error: "This purchase has no subscription to manage." }, { status: 400 });
  }

  if (!isStripeConfigured()) {
    return NextResponse.json({ error: "Payments aren't available yet." }, { status: 503 });
  }

  try {
    const session = await getStripeClient().billingPortal.sessions.create({
      customer: purchase.stripe_customer_id,
      return_url: `${getSiteUrl(request)}/purchases/${purchase.id}`,
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("Billing portal failed", error);
    return NextResponse.json({ error: "Payments aren't available yet." }, { status: 503 });
  }
}
