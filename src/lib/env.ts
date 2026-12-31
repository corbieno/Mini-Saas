import { getPlatformFeeSetting } from "@/lib/platform-fee";

export function getSupabasePublicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return null;
  }

  return { url, anonKey };
}

export function getSupabaseServiceKey() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || null;
}

export function isSupabaseConfigured() {
  return getSupabasePublicEnv() !== null;
}

export function isStripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function isStripeWebhookConfigured() {
  return Boolean(process.env.STRIPE_WEBHOOK_SECRET);
}

export function isStripeConnectWebhookConfigured() {
  return Boolean(process.env.STRIPE_CONNECT_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET);
}

export function isPaymentsConfigured() {
  return Boolean(
    isStripeConfigured() &&
      getSupabaseServiceKey() &&
      getSupabasePublicEnv() &&
      getPlatformFeeSetting().ok,
  );
}

export function getSiteUrl(request?: Request) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (configured) {
    return configured;
  }

  if (request) {
    return new URL(request.url).origin;
  }

  return "http://localhost:3000";
}
