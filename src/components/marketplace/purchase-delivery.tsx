"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ListingDeliveryRecord } from "@/lib/listing-delivery";

export function PurchaseDelivery({
  purchaseId,
  delivery,
  licenseKey,
  accessReason,
}: {
  purchaseId: string;
  delivery: ListingDeliveryRecord | null;
  licenseKey: string | null;
  accessReason: string | null;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function download() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/purchases/${purchaseId}/download`, { method: "POST" });
      const payload = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !payload.url) {
        throw new Error(payload.error || "Could not create a download link.");
      }
      window.location.href = payload.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create a download link.");
    } finally {
      setPending(false);
    }
  }

  if (accessReason) {
    return <p className="text-sm text-muted-foreground">{accessReason}</p>;
  }

  if (!delivery) {
    return <p className="text-sm text-muted-foreground">Delivery details aren&apos;t available yet.</p>;
  }

  return (
    <div className="space-y-3 rounded-2xl border border-border p-5">
      <h2 className="text-lg font-semibold text-foreground">Get the app</h2>
      {delivery.hosted_enabled && delivery.hosted_url ? (
        <Button asChild>
          <a href={delivery.hosted_url} target="_blank" rel="noreferrer">
            Open hosted app
          </a>
        </Button>
      ) : null}
      {delivery.file_enabled && delivery.file_path ? (
        <Button variant="outline" disabled={pending} onClick={() => void download()}>
          {pending ? "Preparing download…" : `Download ${delivery.file_name ?? "file"}`}
        </Button>
      ) : null}
      {delivery.repo_enabled ? (
        <div className="space-y-2 text-sm">
          {delivery.repo_url ? (
            <p>
              Repository:{" "}
              <a href={delivery.repo_url} className="underline" target="_blank" rel="noreferrer">
                {delivery.repo_url}
              </a>
            </p>
          ) : null}
          {delivery.install_guide ? <p className="whitespace-pre-wrap text-muted-foreground">{delivery.install_guide}</p> : null}
        </div>
      ) : null}
      {delivery.instructions ? <p className="whitespace-pre-wrap text-sm text-muted-foreground">{delivery.instructions}</p> : null}
      {licenseKey ? (
        <p className="text-sm">
          License key: <code className="rounded bg-muted px-2 py-1">{licenseKey}</code>
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">A license key appears here after the purchase is recorded.</p>
      )}
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
