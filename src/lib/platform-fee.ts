/**
 * Platform fee is one server-side setting: STRIPE_PLATFORM_FEE_PERCENT.
 * The owner chose 20% of each sale (subscriptions, including renewals, and
 * one-time purchases). Checkout refuses to start when the setting is missing
 * or invalid. There is no code default.
 */

export const PLATFORM_FEE_ENV = "STRIPE_PLATFORM_FEE_PERCENT";

/** Documented owner value. Runtime still reads the env var; this is not a fallback. */
export const DOCUMENTED_PLATFORM_FEE_PERCENT = 20;

export type PlatformFeeParse =
  | { ok: true; percent: number }
  | { ok: false; reason: "missing" | "invalid" };

export function parsePlatformFeePercent(raw: string | undefined | null): PlatformFeeParse {
  if (raw == null || raw.trim() === "") {
    return { ok: false, reason: "missing" };
  }

  const trimmed = raw.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return { ok: false, reason: "invalid" };
  }

  const percent = Number(trimmed);
  if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
    return { ok: false, reason: "invalid" };
  }

  return { ok: true, percent };
}

export function getPlatformFeeSetting(): PlatformFeeParse {
  return parsePlatformFeePercent(process.env[PLATFORM_FEE_ENV]);
}

export function requirePlatformFeePercent(): number {
  const parsed = getPlatformFeeSetting();
  if (!parsed.ok) {
    throw new Error(
      parsed.reason === "missing"
        ? "Platform fee is not configured. Set STRIPE_PLATFORM_FEE_PERCENT before checkout."
        : "Platform fee setting is invalid. STRIPE_PLATFORM_FEE_PERCENT must be a number greater than 0 and at most 100.",
    );
  }
  return parsed.percent;
}

/** Convert a dollar amount to whole cents. */
export function dollarsToCents(amount: number): number {
  return Math.round(amount * 100);
}

/**
 * Platform fee in whole cents. Rounds half away from zero via Math.round,
 * which is the usual money rounding for positive amounts.
 */
export function platformFeeCents(amountCents: number, percent: number): number {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new Error("Amount must be a non-negative integer number of cents.");
  }
  return Math.round((amountCents * percent) / 100);
}

export function creatorShareCents(amountCents: number, percent: number): number {
  return amountCents - platformFeeCents(amountCents, percent);
}

export function formatFeePercent(percent: number): string {
  return `${percent}%`;
}
