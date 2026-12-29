"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function ManageSubscriptionButton({ purchaseId }: { purchaseId: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openPortal() {
    setError(null);
    setPending(true);
    try {
      const response = await fetch(`/api/purchases/${purchaseId}/portal`, { method: "POST" });
      const payload = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !payload.url) {
        throw new Error(payload.error || "Payments aren't available yet.");
      }
      window.location.href = payload.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payments aren't available yet.");
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button disabled={pending} onClick={() => void openPortal()}>
        {pending ? "Opening…" : "Manage or cancel subscription"}
      </Button>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
