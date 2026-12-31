"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FeePlanFields } from "@/components/creator/fee-plan-fields";
import { ListingDeliveryFields } from "@/components/creator/listing-delivery-fields";
import { ListingImageEditor, type DraftListingImage } from "@/components/creator/listing-image-editor";
import {
  EMPTY_PLATFORM_DRAFT,
  ListingPlatformFields,
  type ListingPlatformDraft,
} from "@/components/creator/listing-platform-fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { slugify } from "@/lib/format";
import { listingPlatformWriteFromForm } from "@/lib/listing-platform";
import {
  deliveryDraftFromRecord,
  deliveryReadiness,
  EMPTY_DELIVERY_DRAFT,
  type ListingDeliveryDraft,
  type ListingDeliveryRecord,
} from "@/lib/listing-delivery";
import { APP_CATEGORIES, type MarketplaceApp } from "@/lib/types";

type FeePlanUi = {
  platformFeePercent: number | null;
  adOptionAvailable: boolean;
};

type ListingEditorDialogProps = {
  mode: "create" | "edit";
  app?: MarketplaceApp;
} & FeePlanUi;

function revokeBlob(url: string | null) {
  if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
}

async function readJson(response: Response) {
  const payload = (await response.json().catch(() => ({}))) as { error?: string; data?: { id?: string; path?: string } };
  if (!response.ok) {
    throw new Error(payload.error || "Request failed");
  }
  return payload;
}

export function CreateAppDialog(props: FeePlanUi) {
  return <ListingEditorDialog mode="create" {...props} />;
}

export function EditAppDialog({ app, ...props }: { app: MarketplaceApp } & FeePlanUi) {
  return <ListingEditorDialog mode="edit" app={app} {...props} />;
}

function ListingEditorDialog({ mode, app, platformFeePercent, adOptionAvailable }: ListingEditorDialogProps) {
  const router = useRouter();
  const baseId = useId();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState<string>("Sales Ops");
  const [summary, setSummary] = useState("");
  const [price, setPrice] = useState("29");
  const [pricingModel, setPricingModel] = useState("subscription");
  const [feePlan, setFeePlan] = useState<"percent" | "ad_option">("percent");
  const [cover, setCover] = useState<DraftListingImage | null>(null);
  const [gallery, setGallery] = useState<DraftListingImage[]>([]);
  const [platform, setPlatform] = useState<ListingPlatformDraft>(EMPTY_PLATFORM_DRAFT);
  const [delivery, setDelivery] = useState<ListingDeliveryDraft>(EMPTY_DELIVERY_DRAFT);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const listingIdRef = useRef<string | null>(app?.id ?? null);
  const savedRef = useRef(false);
  const imagesRef = useRef<{ cover: DraftListingImage | null; gallery: DraftListingImage[] }>({ cover: null, gallery: [] });
  imagesRef.current = { cover, gallery };

  const originalPaths = new Set(
    [app?.cover_image_path, ...(app?.gallery_images ?? []).map((image) => image.path)].filter((path): path is string => Boolean(path)),
  );
  const categories = (APP_CATEGORIES as readonly string[]).includes(category) ? APP_CATEGORIES : [category, ...APP_CATEGORIES];

  function retire(image: DraftListingImage) {
    revokeBlob(image.previewUrl);
    const id = listingIdRef.current;
    if (id && image.path && !originalPaths.has(image.path)) {
      void fetch(`/api/apps/${id}/images`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: image.path }),
      });
    }
  }

  function cleanupUnsaved() {
    const images = [imagesRef.current.cover, ...imagesRef.current.gallery].filter((image): image is DraftListingImage => Boolean(image));
    if (savedRef.current) {
      for (const image of images) revokeBlob(image.previewUrl);
      return;
    }
    for (const image of images) retire(image);
  }

  function loadForm() {
    savedRef.current = false;
    listingIdRef.current = app?.id ?? null;
    setTitle(app?.title ?? "");
    setSlug(app?.slug ?? "");
    setCategory(app?.category ?? "Sales Ops");
    setSummary(app?.summary ?? "");
    setPrice(app ? (app.price == null ? "" : String(app.price)) : "29");
    setPricingModel(app?.pricing_model ?? "subscription");
    setFeePlan(app?.fee_plan === "ad_option" ? "ad_option" : "percent");
    setPlatform({
      builtWith: app?.built_with ?? [],
      noAi: Boolean(app?.no_ai),
      sourceKind: app?.source_kind ?? "",
      repositoryUrl: app?.repository_url ?? "",
      license: app?.license ?? "",
      hostingModel: app?.hosting_model ?? "",
    });
    setDelivery(EMPTY_DELIVERY_DRAFT);
    if (app?.id) {
      void fetch(`/api/apps/${app.id}/delivery`)
        .then(async (response) => {
          const payload = (await response.json().catch(() => ({}))) as { data?: ListingDeliveryRecord | null };
          if (response.ok) setDelivery(deliveryDraftFromRecord(payload.data));
        })
        .catch(() => undefined);
    }
    setSlugTouched(mode === "edit");
    setCover(
      app?.cover_image_path
        ? { key: app.cover_image_path, path: app.cover_image_path, file: null, previewUrl: app.cover_image_url }
        : null,
    );
    setGallery(
      (app?.gallery_images ?? []).map((image) => ({
        key: image.path,
        path: image.path,
        file: null,
        previewUrl: image.url,
      })),
    );
    setError(null);
  }

  function handleOpenChange(next: boolean) {
    if (pending) return;
    if (next) {
      loadForm();
      setOpen(true);
      return;
    }
    const shouldRefresh = savedRef.current || (mode === "create" && Boolean(listingIdRef.current));
    cleanupUnsaved();
    listingIdRef.current = app?.id ?? null;
    setOpen(false);
    if (shouldRefresh) router.refresh();
  }

  async function uploadDraft(appId: string, image: DraftListingImage) {
    if (image.path || !image.file) return image;
    const body = new FormData();
    body.append("file", image.file);
    const response = await fetch(`/api/apps/${appId}/images`, { method: "POST", body });
    const payload = await readJson(response);
    const path = payload.data?.path;
    if (!path) throw new Error("Could not upload image");
    return { ...image, path, file: null };
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const platformWrite = listingPlatformWriteFromForm(platform);
    if (!platformWrite.ok) {
      setError(platformWrite.error);
      setPending(false);
      return;
    }

    const fields = {
      title,
      slug: slug || slugify(title),
      category,
      summary,
      price: price === "" ? null : Number(price),
      pricing_model: pricingModel,
      fee_plan: feePlan,
      built_with: platformWrite.value.built_with,
      no_ai: platformWrite.value.no_ai,
      source_kind: platformWrite.value.source_kind,
      repository_url: platformWrite.value.repository_url,
      license: platformWrite.value.license,
      hosting_model: platformWrite.value.hosting_model,
    };

    try {
      let id = listingIdRef.current;
      const existed = Boolean(id);
      if (!id) {
        const response = await fetch("/api/apps", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...fields, status: "draft" }),
        });
        const payload = await readJson(response);
        id = payload.data?.id ?? null;
        if (!id) throw new Error("Could not create app");
        listingIdRef.current = id;
      }

      let nextCover = cover;
      if (nextCover) {
        try {
          nextCover = await uploadDraft(id, nextCover);
        } catch (uploadError) {
          imagesRef.current = { ...imagesRef.current, cover: nextCover };
          throw uploadError;
        }
        imagesRef.current = { ...imagesRef.current, cover: nextCover };
        setCover(nextCover);
      }

      const nextGallery = [...gallery];
      for (let index = 0; index < nextGallery.length; index += 1) {
        const image = nextGallery[index];
        if (!image) continue;
        try {
          nextGallery[index] = await uploadDraft(id, image);
        } catch (uploadError) {
          imagesRef.current = { cover: nextCover, gallery: nextGallery };
          setGallery(nextGallery);
          throw uploadError;
        }
      }
      imagesRef.current = { cover: nextCover, gallery: nextGallery };
      setGallery(nextGallery);

      const nextCoverPath = nextCover?.path ?? null;
      const nextGalleryPaths = nextGallery.map((image) => image.path).filter((path): path is string => Boolean(path));
      const originalGallery = (app?.gallery_images ?? []).map((image) => image.path);
      const imagesChanged =
        nextCoverPath !== (app?.cover_image_path ?? null) || nextGalleryPaths.join("\0") !== originalGallery.join("\0");

      if (existed || imagesChanged) {
        const response = await fetch(`/api/apps/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...fields,
            ...(imagesChanged ? { cover_image_path: nextCoverPath, gallery_image_paths: nextGalleryPaths } : {}),
          }),
        });
        await readJson(response);
      }

      const readiness = deliveryReadiness(delivery);
      const deliveryResponse = await fetch(`/api/apps/${id}/delivery`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hosted_enabled: delivery.hostedEnabled,
          hosted_url: delivery.hostedUrl,
          file_enabled: delivery.fileEnabled,
          file_path: delivery.filePath,
          file_name: delivery.fileName,
          repo_enabled: delivery.repoEnabled,
          repo_url: delivery.repoUrl,
          install_guide: delivery.installGuide,
          instructions: delivery.instructions,
          publish: readiness.ready,
        }),
      });
      const deliveryPayload = (await deliveryResponse.json().catch(() => ({}))) as { error?: string; reasons?: string[] };
      if (!deliveryResponse.ok && deliveryResponse.status !== 409) {
        throw new Error(deliveryPayload.error || "Could not save delivery");
      }
      if (!readiness.ready) {
        setError(readiness.reasons[0] ?? "Add a working delivery method before putting this listing on sale.");
        savedRef.current = true;
        router.refresh();
        return;
      }
      if (!deliveryResponse.ok) {
        throw new Error(deliveryPayload.error || deliveryPayload.reasons?.[0] || "Could not publish listing");
      }

      savedRef.current = true;
      cleanupUnsaved();
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save listing");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {mode === "create" ? (
          <Button>Upload new app</Button>
        ) : (
          <Button variant="outline" size="sm">
            Edit
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "List a Mini SaaS app" : "Edit listing"}</DialogTitle>
        </DialogHeader>
        <form className="max-h-[70vh] min-w-0 space-y-4 overflow-x-hidden overflow-y-auto pr-1" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor={`${baseId}-title`}>Title</Label>
            <Input
              id={`${baseId}-title`}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (!slugTouched) setSlug(slugify(event.target.value));
              }}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${baseId}-slug`}>Slug</Label>
            <Input
              id={`${baseId}-slug`}
              value={slug}
              onChange={(event) => {
                setSlugTouched(true);
                setSlug(slugify(event.target.value));
              }}
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={`${baseId}-category`}>Category</Label>
              <select
                id={`${baseId}-category`}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${baseId}-pricing`}>Pricing</Label>
              <select
                id={`${baseId}-pricing`}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm"
                value={pricingModel}
                onChange={(event) => setPricingModel(event.target.value)}
              >
                <option value="subscription">Monthly subscription</option>
                <option value="one_time">One-time purchase</option>
                <option value="free">Free</option>
              </select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${baseId}-price`}>Price (USD)</Label>
            <Input
              id={`${baseId}-price`}
              type="number"
              min={0}
              step="0.01"
              value={pricingModel === "free" ? "0" : price}
              onChange={(event) => setPrice(event.target.value)}
              disabled={pricingModel === "free"}
            />
          </div>
          {pricingModel !== "free" ? (
            <FeePlanFields
              feePlan={feePlan}
              price={price}
              platformFeePercent={platformFeePercent}
              adOptionAvailable={adOptionAvailable}
              disabled={pending}
              onChange={setFeePlan}
            />
          ) : null}
          <div className="space-y-2">
            <Label htmlFor={`${baseId}-summary`}>Summary</Label>
            <Textarea
              id={`${baseId}-summary`}
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              placeholder="What this automation does for buyers"
            />
          </div>
          <ListingPlatformFields
            idPrefix={baseId}
            value={platform}
            disabled={pending}
            onChange={setPlatform}
          />
          <ListingImageEditor
            cover={cover}
            gallery={gallery}
            disabled={pending}
            onCoverChange={setCover}
            onGalleryChange={setGallery}
            onRetire={retire}
          />
          <ListingDeliveryFields
            idPrefix={baseId}
            value={delivery}
            disabled={pending}
            uploading={uploadingFile}
            onChange={setDelivery}
            onUpload={(file) => {
              void (async () => {
                setUploadingFile(true);
                setError(null);
                try {
                  let id = listingIdRef.current;
                  if (!id) {
                    const response = await fetch("/api/apps", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        title: title || "Untitled app",
                        slug: slug || slugify(title || "untitled-app"),
                        category,
                        summary,
                        price: price === "" ? null : Number(price),
                        pricing_model: pricingModel,
                        fee_plan: feePlan,
                        status: "draft",
                      }),
                    });
                    const payload = await readJson(response);
                    id = payload.data?.id ?? null;
                    if (!id) throw new Error("Save the listing before uploading a file.");
                    listingIdRef.current = id;
                  }
                  const body = new FormData();
                  body.append("file", file);
                  const response = await fetch(`/api/apps/${id}/delivery`, { method: "POST", body });
                  const payload = (await response.json().catch(() => ({}))) as {
                    error?: string;
                    data?: { path?: string; name?: string };
                  };
                  if (!response.ok || !payload.data?.path) {
                    throw new Error(payload.error || "Could not upload the delivery file");
                  }
                  setDelivery((current) => ({
                    ...current,
                    fileEnabled: true,
                    filePath: payload.data?.path ?? null,
                    fileName: payload.data?.name ?? file.name,
                  }));
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Could not upload the delivery file");
                } finally {
                  setUploadingFile(false);
                }
              })();
            }}
          />
          {error ? (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : mode === "create" ? "Save and publish" : "Save listing"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
