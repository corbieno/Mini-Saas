"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { deliveryReadiness, type ListingDeliveryDraft } from "@/lib/listing-delivery";

export function ListingDeliveryFields({
  idPrefix,
  value,
  disabled,
  uploading,
  onChange,
  onUpload,
}: {
  idPrefix: string;
  value: ListingDeliveryDraft;
  disabled?: boolean;
  uploading?: boolean;
  onChange: (next: ListingDeliveryDraft) => void;
  onUpload: (file: File) => void;
}) {
  const readiness = deliveryReadiness(value);

  return (
    <fieldset className="space-y-3 rounded-2xl border border-border p-4" disabled={disabled}>
      <legend className="px-1 text-sm font-medium text-foreground">Delivery</legend>
      <p className="text-xs text-muted-foreground">
        Buyers get the app only after purchase. Choose a hosted link, a downloadable file, a repo or install guide, or more than one.
        Files are stored privately and are not scanned for malware.
      </p>

      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={value.hostedEnabled}
          onCheckedChange={(checked) => onChange({ ...value, hostedEnabled: checked === true })}
        />
        Hosted web link
      </label>
      {value.hostedEnabled ? (
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-hosted`}>Hosted app URL</Label>
          <Input
            id={`${idPrefix}-hosted`}
            value={value.hostedUrl}
            onChange={(event) => onChange({ ...value, hostedUrl: event.target.value })}
            placeholder="https://app.example.com"
          />
        </div>
      ) : null}

      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={value.fileEnabled}
          onCheckedChange={(checked) => onChange({ ...value, fileEnabled: checked === true })}
        />
        Downloadable file
      </label>
      {value.fileEnabled ? (
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-file`}>App file</Label>
          <Input
            id={`${idPrefix}-file`}
            type="file"
            disabled={disabled || uploading}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onUpload(file);
            }}
          />
          <p className="text-xs text-muted-foreground">
            {value.fileName ? `Saved file: ${value.fileName}` : "No file uploaded yet."} Up to 50 MB.
          </p>
        </div>
      ) : null}

      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={value.repoEnabled}
          onCheckedChange={(checked) => onChange({ ...value, repoEnabled: checked === true })}
        />
        Repo, template, or install guide
      </label>
      {value.repoEnabled ? (
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-repo`}>Repository or template URL</Label>
          <Input
            id={`${idPrefix}-repo`}
            value={value.repoUrl}
            onChange={(event) => onChange({ ...value, repoUrl: event.target.value })}
            placeholder="https://github.com/example/app"
          />
          <Label htmlFor={`${idPrefix}-guide`}>Install guide</Label>
          <Textarea
            id={`${idPrefix}-guide`}
            value={value.installGuide}
            onChange={(event) => onChange({ ...value, installGuide: event.target.value })}
            placeholder="Clone the repo, copy .env.example, then run npm install && npm start."
          />
        </div>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-instructions`}>Setup instructions</Label>
        <Textarea
          id={`${idPrefix}-instructions`}
          value={value.instructions}
          onChange={(event) => onChange({ ...value, instructions: event.target.value })}
          placeholder="Short notes the buyer sees after purchase."
        />
      </div>

      {readiness.ready ? (
        <p className="text-xs text-muted-foreground">Delivery is ready. This listing can go on sale.</p>
      ) : (
        <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">This listing cannot go on sale yet.</p>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            {readiness.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      )}
      {uploading ? <p className="text-xs text-muted-foreground">Uploading file…</p> : null}
    </fieldset>
  );
}
