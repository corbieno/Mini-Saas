/**
 * Idempotent AND retryable webhook recording.
 *
 * Today's handler inserted the event id first and treated a unique violation
 * as a duplicate. If the first attempt failed after insert, Stripe's retry
 * was acknowledged as a duplicate and the event was lost.
 *
 * A retry of an unprocessed event must run the handler again. Only a
 * successfully processed event is a duplicate.
 */

export type WebhookEventRow = {
  id: string;
  processed: boolean;
};

export type WebhookEventStore = {
  insert(row: { id: string; event_type: string; payload: unknown }): Promise<"inserted" | "duplicate">;
  get(id: string): Promise<WebhookEventRow | null>;
  markProcessed(id: string): Promise<void>;
  markFailed(id: string, error: string): Promise<void>;
};

export async function claimWebhookEvent(
  store: WebhookEventStore,
  event: { id: string; type: string; payload: unknown },
): Promise<"process" | "duplicate"> {
  const inserted = await store.insert({
    id: event.id,
    event_type: event.type,
    payload: event.payload,
  });

  if (inserted === "inserted") {
    return "process";
  }

  const existing = await store.get(event.id);
  if (existing?.processed) {
    return "duplicate";
  }

  return "process";
}

export async function processClaimedWebhookEvent(
  store: WebhookEventStore,
  eventId: string,
  handler: () => Promise<void>,
): Promise<void> {
  try {
    await handler();
    await store.markProcessed(eventId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook handler failed";
    await store.markFailed(eventId, message);
    throw error;
  }
}
