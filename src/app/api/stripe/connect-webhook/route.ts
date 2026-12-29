import { NextResponse } from "next/server";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { isStripeConfigured } from "@/lib/env";
import {
  handleConnectStripeEvent,
  ingestStripeWebhook,
  processVerifiedStripeEvent,
} from "@/lib/stripe-webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  const secrets = [process.env.STRIPE_CONNECT_WEBHOOK_SECRET, process.env.STRIPE_WEBHOOK_SECRET].filter(
    (value): value is string => Boolean(value),
  );

  if (!signature || secrets.length === 0) {
    return NextResponse.json({ error: "Payments aren't available yet." }, { status: 503 });
  }

  if (!isStripeConfigured() || !isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Payments aren't available yet." }, { status: 503 });
  }

  const body = await request.text();

  let verified: Awaited<ReturnType<typeof ingestStripeWebhook>>;
  try {
    verified = await ingestStripeWebhook({
      rawBody: body,
      signature,
      secrets,
      scope: "connect",
    });
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  if (verified.kind !== "snapshot") {
    return NextResponse.json({ received: true, ignored: true });
  }

  try {
    const result = await processVerifiedStripeEvent(
      { id: verified.event.id, type: verified.event.type },
      verified.event,
      async () => {
        await handleConnectStripeEvent(verified.event);
      },
    );
    return NextResponse.json({ received: true, duplicate: result.duplicate, type: verified.event.type });
  } catch (error) {
    console.error("Connect webhook processing error", error);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }
}
