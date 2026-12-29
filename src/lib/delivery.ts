/**
 * Hook for paid delivery (downloads, hosted-access links, license keys).
 * Checkout records the purchase; this module is where fulfillment of the
 * product itself will plug in later. Confirmation pages must not claim that
 * access was delivered.
 */

export type DeliveryPurchase = {
  id: string;
  app_id: string;
  buyer_user_id: string;
  status: string;
};

export async function onPurchaseReadyForDelivery(purchase: DeliveryPurchase): Promise<void> {
  void purchase;
  // Intentionally empty until delivery is in scope.
}
