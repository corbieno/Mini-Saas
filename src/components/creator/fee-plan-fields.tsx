"use client";

import { Button } from "@/components/ui/button";
import { formatUsd } from "@/lib/format";
import { creatorShareCents, dollarsToCents, platformFeeCents } from "@/lib/platform-fee";

export function FeePlanFields({
  feePlan,
  price,
  platformFeePercent,
  adOptionAvailable,
  disabled,
  onChange,
}: {
  feePlan: "percent" | "ad_option";
  price: string;
  platformFeePercent: number | null;
  adOptionAvailable: boolean;
  disabled?: boolean;
  onChange: (plan: "percent" | "ad_option") => void;
}) {
  const amount = price === "" ? null : Number(price);
  const cents = amount != null && Number.isFinite(amount) ? dollarsToCents(amount) : null;
  const percent = platformFeePercent;
  const percentFee = cents != null && percent != null ? platformFeeCents(cents, percent) : null;
  const creatorKeep = cents != null && percent != null ? creatorShareCents(cents, percent) : null;
  const percentLabel = percent != null ? `${percent}% per sale` : "Platform fee";

  return (
    <div className="space-y-3 rounded-2xl border border-border p-4">
      <div>
        <p className="text-sm font-medium text-foreground">Platform fee</p>
        <p className="text-xs text-muted-foreground">
          {feePlan === "ad_option"
            ? "Ad Option: no platform fee; Stripe processing still applies. Ads appear on this listing. Creators do not earn ad revenue."
            : `${percentLabel} goes to Mini SaaS. You keep the rest, and Mini SaaS pays Stripe processing from its fee.`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant={feePlan === "percent" ? "default" : "outline"}
          disabled={disabled}
          onClick={() => onChange("percent")}
        >
          {percentLabel}
        </Button>
        <Button
          type="button"
          variant={feePlan === "ad_option" ? "default" : "outline"}
          disabled={disabled || !adOptionAvailable}
          onClick={() => onChange("ad_option")}
        >
          Ad Option
        </Button>
      </div>
      {!adOptionAvailable ? (
        <p className="text-xs text-muted-foreground">Ad Option is coming soon. Ads are not configured yet, so this listing stays on the {percent ?? 20}% plan.</p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Ad Option removes the platform fee and shows ads on the listing. Creators do not earn ad revenue.
        </p>
      )}
      {feePlan === "percent" && percentFee != null && creatorKeep != null ? (
        <p className="text-xs text-muted-foreground">
          On a {formatUsd((cents ?? 0) / 100)} sale, Mini SaaS keeps {formatUsd(percentFee / 100)} and you receive {formatUsd(creatorKeep / 100)} before Stripe processing, which Mini SaaS pays.
        </p>
      ) : null}
      {feePlan === "ad_option" ? (
        <p className="text-xs text-muted-foreground">No platform fee; Stripe processing still applies.</p>
      ) : null}
    </div>
  );
}
