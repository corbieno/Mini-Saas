"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  LISTING_PLATFORMS,
  listingPlatformWriteFromForm,
  MAX_BUILT_WITH,
} from "@/lib/listing-platform";

export type ListingPlatformDraft = {
  builtWith: string[];
  noAi: boolean;
  sourceKind: string;
  repositoryUrl: string;
  license: string;
  hostingModel: string;
};

export const EMPTY_PLATFORM_DRAFT: ListingPlatformDraft = {
  builtWith: [],
  noAi: false,
  sourceKind: "",
  repositoryUrl: "",
  license: "",
  hostingModel: "",
};

export function ListingPlatformFields({
  idPrefix,
  value,
  disabled,
  onChange,
}: {
  idPrefix: string;
  value: ListingPlatformDraft;
  disabled?: boolean;
  onChange: (next: ListingPlatformDraft) => void;
}) {
  const [custom, setCustom] = useState("");
  const parsed = listingPlatformWriteFromForm(value);

  function togglePlatform(name: string, checked: boolean) {
    const next = checked
      ? [...value.builtWith.filter((item) => item.toLowerCase() !== name.toLowerCase()), name]
      : value.builtWith.filter((item) => item.toLowerCase() !== name.toLowerCase());
    onChange({ ...value, noAi: false, builtWith: next });
  }

  function addCustom() {
    const name = custom.trim();
    if (!name) return;
    if (value.builtWith.some((item) => item.toLowerCase() === name.toLowerCase())) {
      setCustom("");
      return;
    }
    if (value.builtWith.length >= MAX_BUILT_WITH) return;
    onChange({ ...value, noAi: false, builtWith: [...value.builtWith, name] });
    setCustom("");
  }

  return (
    <div className="space-y-4 rounded-xl border border-border bg-muted/30 p-4">
      <div className="space-y-2">
        <Label>Built with</Label>
        <p className="text-xs text-muted-foreground">
          Optional. Name any models, runtimes, or tools. No platform is required.
        </p>
        <div className="flex flex-wrap gap-2">
          {LISTING_PLATFORMS.map((name) => {
            const checked = value.builtWith.some((item) => item.toLowerCase() === name.toLowerCase());
            return (
              <label
                key={name}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-2 py-1 text-xs"
              >
                <Checkbox
                  checked={checked}
                  disabled={disabled || value.noAi}
                  onCheckedChange={(next) => togglePlatform(name, next === true)}
                />
                {name}
              </label>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          <Input
            id={`${idPrefix}-custom-platform`}
            value={custom}
            disabled={disabled || value.noAi}
            placeholder="Add another platform"
            onChange={(event) => setCustom(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addCustom();
              }
            }}
          />
          <Button type="button" variant="outline" disabled={disabled || value.noAi} onClick={addCustom}>
            Add
          </Button>
        </div>
        {value.builtWith.filter((name) => !LISTING_PLATFORMS.some((item) => item.toLowerCase() === name.toLowerCase()))
          .length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {value.builtWith
              .filter((name) => !LISTING_PLATFORMS.some((item) => item.toLowerCase() === name.toLowerCase()))
              .map((name) => (
                <Badge key={name} variant="secondary" className="gap-1">
                  {name}
                  <button
                    type="button"
                    className="text-muted-foreground"
                    disabled={disabled}
                    onClick={() =>
                      onChange({
                        ...value,
                        builtWith: value.builtWith.filter((item) => item !== name),
                      })
                    }
                  >
                    ×
                  </button>
                </Badge>
              ))}
          </div>
        ) : null}
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={value.noAi}
            disabled={disabled}
            onCheckedChange={(next) =>
              onChange({
                ...value,
                noAi: next === true,
                builtWith: next === true ? [] : value.builtWith,
              })
            }
          />
          No AI
        </label>
      </div>

      <div className="space-y-3">
        <div>
          <Label htmlFor={`${idPrefix}-source`}>Source</Label>
          <p className="text-xs text-muted-foreground">
            Optional. Open-weight means the model weights are public; that is not always open source.
          </p>
        </div>
        <select
          id={`${idPrefix}-source`}
          className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
          value={value.sourceKind}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, sourceKind: event.target.value })}
        >
          <option value="">Not specified</option>
          <option value="open_source">Open source</option>
          <option value="open_weight">Open-weight</option>
        </select>
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-repo`}>Public repository URL</Label>
          <Input
            id={`${idPrefix}-repo`}
            value={value.repositoryUrl}
            disabled={disabled}
            placeholder="https://"
            onChange={(event) => onChange({ ...value, repositoryUrl: event.target.value })}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`${idPrefix}-license`}>License</Label>
            <Input
              id={`${idPrefix}-license`}
              value={value.license}
              disabled={disabled}
              placeholder="MIT, Apache-2.0, …"
              onChange={(event) => onChange({ ...value, license: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${idPrefix}-hosting`}>Hosting</Label>
            <select
              id={`${idPrefix}-hosting`}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              value={value.hostingModel}
              disabled={disabled}
              onChange={(event) => onChange({ ...value, hostingModel: event.target.value })}
            >
              <option value="">Not specified</option>
              <option value="hosted">Hosted by creator</option>
              <option value="self_hosted">Self-hosted by buyer</option>
              <option value="both">Both</option>
            </select>
          </div>
        </div>
      </div>
      {!parsed.ok ? (
        <p className="text-sm text-destructive" role="alert">
          {parsed.error}
        </p>
      ) : null}
    </div>
  );
}
