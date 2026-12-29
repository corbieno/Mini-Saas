"use client";

import { Button } from "@/components/ui/button";

export function AdConsentBanner() {
  async function choose(value: "granted" | "denied") {
    await fetch("/api/ads/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consent: value }),
    });
    window.location.reload();
  }

  return (
    <div className="mt-3 space-y-2 rounded-xl border border-border bg-background p-3">
      <p className="text-sm text-foreground">
        This listing uses advertising. Tracking ads wait for your consent where required.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => void choose("granted")}>
          Allow ads
        </Button>
        <Button size="sm" variant="outline" onClick={() => void choose("denied")}>
          Decline
        </Button>
      </div>
    </div>
  );
}
