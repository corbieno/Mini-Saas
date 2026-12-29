import { NextResponse } from "next/server";
import { requireOwnedListing } from "@/lib/data/owned-listing";
import {
  deliveryFilePath,
  deliveryReadiness,
  isMissingDeliveryRelation,
  LISTING_DELIVERIES_BUCKET,
  DELIVERY_FILE_MAX_BYTES,
  type ListingDeliveryDraft,
} from "@/lib/listing-delivery";
import { isSafeHttpUrl } from "@/lib/listing-platform";

type RouteContext = { params: Promise<{ id: string }> };

function readDraft(body: Record<string, unknown>, currentPath: string | null, currentName: string | null): ListingDeliveryDraft {
  return {
    hostedEnabled: body.hosted_enabled !== false && body.hostedEnabled !== false,
    hostedUrl: typeof body.hosted_url === "string" ? body.hosted_url : typeof body.hostedUrl === "string" ? body.hostedUrl : "",
    fileEnabled: body.file_enabled === true || body.fileEnabled === true,
    filePath: typeof body.file_path === "string" ? body.file_path : currentPath,
    fileName: typeof body.file_name === "string" ? body.file_name : currentName,
    repoEnabled: body.repo_enabled === true || body.repoEnabled === true,
    repoUrl: typeof body.repo_url === "string" ? body.repo_url : typeof body.repoUrl === "string" ? body.repoUrl : "",
    installGuide:
      typeof body.install_guide === "string" ? body.install_guide : typeof body.installGuide === "string" ? body.installGuide : "",
    instructions: typeof body.instructions === "string" ? body.instructions : "",
  };
}

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const owned = await requireOwnedListing(id);
  if (!owned.ok) {
    return NextResponse.json({ error: owned.error }, { status: owned.status });
  }

  const { data, error } = await owned.supabase.from("listing_deliveries").select("*").eq("app_id", id).maybeSingle();
  if (error) {
    const status = isMissingDeliveryRelation(error.message) ? 503 : 400;
    return NextResponse.json(
      {
        error: status === 503
          ? "Apply supabase/migrations/20261229200000_app_delivery.sql before saving delivery."
          : error.message,
      },
      { status },
    );
  }

  return NextResponse.json({ data });
}

export async function PUT(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const owned = await requireOwnedListing(id);
  if (!owned.ok) {
    return NextResponse.json({ error: owned.error }, { status: owned.status });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { data: current } = await owned.supabase.from("listing_deliveries").select("file_path, file_name").eq("app_id", id).maybeSingle();
  const draft = readDraft(
    body,
    (current as { file_path?: string | null } | null)?.file_path ?? null,
    (current as { file_name?: string | null } | null)?.file_name ?? null,
  );

  if (draft.hostedUrl && !isSafeHttpUrl(draft.hostedUrl.trim())) {
    return NextResponse.json({ error: "Hosted delivery needs an http or https link." }, { status: 400 });
  }
  if (draft.repoUrl && !isSafeHttpUrl(draft.repoUrl.trim())) {
    return NextResponse.json({ error: "Repository links must be http or https." }, { status: 400 });
  }

  const readiness = deliveryReadiness(draft);
  const row = {
    app_id: id,
    hosted_enabled: draft.hostedEnabled,
    hosted_url: draft.hostedUrl.trim() || null,
    file_enabled: draft.fileEnabled,
    file_path: draft.fileEnabled ? draft.filePath : draft.filePath,
    file_name: draft.fileName,
    repo_enabled: draft.repoEnabled,
    repo_url: draft.repoUrl.trim() || null,
    install_guide: draft.installGuide.trim() || null,
    instructions: draft.instructions.trim() || null,
  };

  const { error } = await owned.supabase.from("listing_deliveries").upsert(row, { onConflict: "app_id" });
  if (error) {
    const status = isMissingDeliveryRelation(error.message) ? 503 : 400;
    return NextResponse.json(
      {
        error: status === 503
          ? "Apply supabase/migrations/20261229200000_app_delivery.sql before saving delivery."
          : error.message,
      },
      { status },
    );
  }

  const publish = body.publish === true;
  if (publish) {
    if (!readiness.ready) {
      return NextResponse.json({ error: readiness.reasons[0], reasons: readiness.reasons, ready: false }, { status: 409 });
    }
    const { error: publishError } = await owned.supabase.from("apps").update({ status: "approved" }).eq("id", id);
    if (publishError) {
      return NextResponse.json({ error: publishError.message }, { status: 400 });
    }
  }

  return NextResponse.json({ data: row, ready: readiness.ready, reasons: readiness.reasons });
}

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const owned = await requireOwnedListing(id);
  if (!owned.ok) {
    return NextResponse.json({ error: owned.error }, { status: owned.status });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Upload a delivery file." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
  }
  if (file.size <= 0) {
    return NextResponse.json({ error: "The file is empty." }, { status: 400 });
  }
  if (file.size > DELIVERY_FILE_MAX_BYTES) {
    return NextResponse.json({ error: "Delivery files must be 50 MB or smaller." }, { status: 400 });
  }

  const path = deliveryFilePath(id, file.name);
  const bytes = Buffer.from(await file.arrayBuffer());
  const { error: uploadError } = await owned.supabase.storage.from(LISTING_DELIVERIES_BUCKET).upload(path, bytes, {
    upsert: true,
    contentType: file.type || "application/octet-stream",
  });
  if (uploadError) {
    const status = isMissingDeliveryRelation(uploadError.message) ? 503 : 400;
    return NextResponse.json(
      {
        error: status === 503
          ? "Apply supabase/migrations/20261229200000_app_delivery.sql before uploading delivery files."
          : uploadError.message,
      },
      { status },
    );
  }

  const { error } = await owned.supabase.from("listing_deliveries").upsert(
    {
      app_id: id,
      file_enabled: true,
      file_path: path,
      file_name: file.name,
    },
    { onConflict: "app_id" },
  );
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ data: { path, name: file.name } });
}
