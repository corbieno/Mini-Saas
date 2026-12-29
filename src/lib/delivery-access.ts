/**
 * Purchase access rules for app delivery.
 *
 * Choices:
 * - One-time and free purchases keep access while status is paid or partially_refunded.
 * - Subscriptions keep access while paid, including cancel-at-period-end, until the
 *   subscription actually ends (status cancelled).
 * - past_due keeps access during Stripe's retry window. Access ends if the
 *   subscription is later cancelled or marked unpaid/expired.
 * - Full refunds and lost disputes remove access. A won dispute restores paid.
 * - pending, failed, cancelled, refunded, and disputed do not grant access.
 */

export const ACCESS_GRANTING_STATUSES = ["paid", "past_due", "partially_refunded"] as const;

export type AccessPurchase = {
  status: string;
  pricing_model?: string | null;
  cancel_at_period_end?: boolean | null;
};

export function purchaseGrantsAccess(purchase: AccessPurchase | null | undefined): boolean {
  if (!purchase) return false;
  return (ACCESS_GRANTING_STATUSES as readonly string[]).includes(purchase.status);
}

export function accessDeniedReason(purchase: AccessPurchase | null | undefined): string | null {
  if (!purchase) return "No purchase was found for this app.";
  if (purchaseGrantsAccess(purchase)) return null;
  switch (purchase.status) {
    case "pending":
      return "Payment is still processing. Access opens after the payment is confirmed.";
    case "cancelled":
      return "This subscription has ended, so access is closed.";
    case "refunded":
      return "This purchase was refunded, so access is closed.";
    case "disputed":
      return "This payment is disputed, so access is closed.";
    case "failed":
      return "Payment failed, so access was not opened.";
    default:
      return "This purchase is not active.";
  }
}
