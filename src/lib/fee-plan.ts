import { isAdOptionAvailable } from "./ads/config.ts";
import {
  creatorShareCents,
  dollarsToCents,
  platformFeeCents,
  requirePlatformFeePercent,
} from "./platform-fee.ts";

export const FEE_PLANS = ["percent", "ad_option"] as const;
export type FeePlan = (typeof FEE_PLANS)[number];

export function isFeePlan(value: unknown): value is FeePlan {
  return value === "percent" || value === "ad_option";
}

export function normalizeFeePlan(value: unknown): FeePlan {
  return value === "ad_option" ? "ad_option" : "percent";
}

export function readFeePlanWrite(value: unknown): { ok: true; feePlan: FeePlan } | { ok: false; error: string } {
  if (value == null || value === "") {
    return { ok: true, feePlan: "percent" };
  }
  if (!isFeePlan(value)) {
    return { ok: false, error: "Choose 20% per sale or Ad Option." };
  }
  if (value === "ad_option" && !isAdOptionAvailable()) {
    return { ok: false, error: "Ad Option is coming soon. Ads are not configured yet." };
  }
  return { ok: true, feePlan: value };
}

export type SaleFeeBreakdown = {
  feePlan: FeePlan | "free";
  amountCents: number;
  platformFeePercent: number;
  platformFeeCents: number;
  processingFeeCents: number;
  creatorAmountCents: number;
};

/**
 * Conservative Stripe processing estimate used only until the exact
 * Balance Transaction fee is known. US card pricing is 2.9% + 30¢;
 * international cards and currency conversion cost more, so Ad Option
 * checkout holds a higher estimate and reconciles down after payment.
 */
export function estimateStripeProcessingFeeCents(amountCents: number): number {
  if (amountCents <= 0) return 0;
  return Math.round(amountCents * 0.044) + 30;
}

export function saleFeeBreakdown(input: {
  price: number;
  feePlan: FeePlan;
  processingFeeCents?: number;
}): SaleFeeBreakdown {
  const amountCents = dollarsToCents(input.price);
  const configuredPercent = requirePlatformFeePercent();

  if (input.feePlan === "ad_option") {
    if (!isAdOptionAvailable()) {
      throw new Error("Ad Option is not available until ads are configured.");
    }
    const processingFeeCents = input.processingFeeCents ?? estimateStripeProcessingFeeCents(amountCents);
    const capped = Math.min(processingFeeCents, amountCents);
    return {
      feePlan: "ad_option",
      amountCents,
      platformFeePercent: 0,
      platformFeeCents: 0,
      processingFeeCents: capped,
      creatorAmountCents: amountCents - capped,
    };
  }

  const feeCents = platformFeeCents(amountCents, configuredPercent);
  return {
    feePlan: "percent",
    amountCents,
    platformFeePercent: configuredPercent,
    platformFeeCents: feeCents,
    processingFeeCents: input.processingFeeCents ?? 0,
    creatorAmountCents: creatorShareCents(amountCents, configuredPercent),
  };
}

export function applicationFeeCentsForCheckout(breakdown: SaleFeeBreakdown): number {
  if (breakdown.feePlan === "ad_option") {
    return breakdown.processingFeeCents;
  }
  return breakdown.platformFeeCents;
}
