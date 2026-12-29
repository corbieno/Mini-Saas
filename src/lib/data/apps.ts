import { LISTING_IMAGES_BUCKET, isMissingListingImageColumn } from "@/lib/listing-images";
import {
  isHostingModel,
  isMissingListingPlatformColumn,
  isSourceKind,
  resolveBuiltWith,
} from "@/lib/listing-platform";
import { filterSampleListings, sampleListingBySlug } from "@/lib/sample-listings";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMarketplaceProvider, PUBLIC_APP_STATUSES, type MarketplaceApp } from "@/lib/types";

type CreatorJoin = { workspace_name: string } | { workspace_name: string }[] | null;

type AppRow = {
  id: string;
  title: string;
  slug: string;
  category: string;
  summary: string | null;
  description: string | null;
  pricing_model: string;
  price: number | string | null;
  currency: string;
  status: string;
  featured: boolean;
  tags: string[] | null;
  creator_id: string | null;
  cover_image_path?: string | null;
  gallery_image_paths?: string[] | null;
  built_with?: string[] | null;
  no_ai?: boolean | null;
  source_kind?: string | null;
  repository_url?: string | null;
  license?: string | null;
  hosting_model?: string | null;
  fee_plan?: string | null;
  delivery_ready?: boolean | null;
  creators: CreatorJoin;
};

const APP_SELECT_LEGACY = `
  id,
  title,
  slug,
  category,
  summary,
  description,
  pricing_model,
  price,
  currency,
  status,
  featured,
  tags,
  creator_id,
  creators ( workspace_name )
`;

const APP_SELECT_IMAGES = `
  ${APP_SELECT_LEGACY},
  cover_image_path,
  gallery_image_paths
`;

const APP_SELECT_PLATFORM = `
  ${APP_SELECT_LEGACY},
  built_with,
  no_ai,
  source_kind,
  repository_url,
  license,
  hosting_model
`;

const APP_SELECT_WITHOUT_FEE = `
  ${APP_SELECT_IMAGES},
  built_with,
  no_ai,
  source_kind,
  repository_url,
  license,
  hosting_model
`;

const APP_SELECT = `
  ${APP_SELECT_WITHOUT_FEE},
  fee_plan,
  delivery_ready
`;

const SIGNED_URL_TTL_SECONDS = 60 * 60;

/** Strip characters that break PostgREST `or=` comma syntax. */
function sanitizeSearchTerm(value: string) {
  return value.replace(/[,()]/g, " ").replace(/%/g, "").trim();
}

function marketplaceSearchOrFilter(rawQuery: string) {
  const search = sanitizeSearchTerm(rawQuery);
  if (!search) {
    return null;
  }
  const quotedTag = `"${search.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  return [
    `title.ilike.%${search}%`,
    `summary.ilike.%${search}%`,
    `category.ilike.%${search}%`,
    `tags.cs.{${quotedTag}}`,
    `built_with.cs.{${quotedTag}}`,
    `license.ilike.%${search}%`,
  ].join(",");
}

function marketplaceSearchOrFilterLegacy(rawQuery: string) {
  const search = sanitizeSearchTerm(rawQuery);
  if (!search) {
    return null;
  }
  const quotedTag = `"${search.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  return [
    `title.ilike.%${search}%`,
    `summary.ilike.%${search}%`,
    `category.ilike.%${search}%`,
    `tags.cs.{${quotedTag}}`,
  ].join(",");
}

function creatorName(creators: CreatorJoin) {
  if (!creators) {
    return null;
  }

  return Array.isArray(creators) ? (creators[0]?.workspace_name ?? null) : creators.workspace_name;
}

export function mapAppRow(row: AppRow): MarketplaceApp {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    category: row.category,
    summary: row.summary,
    description: row.description,
    pricing_model: row.pricing_model,
    price: row.price == null ? null : Number(row.price),
    currency: row.currency,
    status: row.status,
    featured: row.featured,
    tags: row.tags ?? [],
    creator_id: row.creator_id,
    creator_name: creatorName(row.creators),
    cover_image_path: row.cover_image_path ?? null,
    cover_image_url: null,
    gallery_images: (row.gallery_image_paths ?? [])
      .filter((path): path is string => typeof path === "string" && path.length > 0)
      .map((path) => ({ path, url: null })),
    built_with: resolveBuiltWith({
      built_with: row.built_with,
      no_ai: row.no_ai,
      tags: row.tags,
    }),
    no_ai: Boolean(row.no_ai),
    source_kind: row.source_kind && isSourceKind(row.source_kind) ? row.source_kind : null,
    repository_url: row.repository_url ?? null,
    license: row.license ?? null,
    hosting_model: row.hosting_model && isHostingModel(row.hosting_model) ? row.hosting_model : null,
    fee_plan: row.fee_plan === "ad_option" ? "ad_option" : "percent",
    delivery_ready: Boolean(row.delivery_ready),
  };
}

type AppQuery = PromiseLike<{ data: unknown; error: { message: string } | null }>;

function missingSelectKind(message: string) {
  const images = isMissingListingImageColumn(message);
  const platform = isMissingListingPlatformColumn(message);
  if (images && platform) return "both" as const;
  if (images) return "images" as const;
  if (platform) return "platform" as const;
  return null;
}

async function selectApps(run: (select: string) => AppQuery) {
  const attempts = [APP_SELECT, APP_SELECT_WITHOUT_FEE, APP_SELECT_IMAGES, APP_SELECT_PLATFORM, APP_SELECT_LEGACY];
  let last: Awaited<AppQuery> | null = null;

  for (const select of attempts) {
    const result = await run(select);
    last = result;
    if (!result.error) return result;
    if (!missingSelectKind(result.error.message) && !/fee_plan|delivery_ready/i.test(result.error.message)) return result;
    if (isMissingListingImageColumn(result.error.message)) {
      console.warn("Listing image columns are missing. Apply supabase/migrations/20261110153000_listing_images.sql.");
    }
    if (isMissingListingPlatformColumn(result.error.message)) {
      console.warn("Listing platform columns are missing. Apply supabase/migrations/20261229180000_listing_platforms.sql.");
    }
  }

  return last ?? { data: null, error: { message: "Failed to list apps" } };
}

async function attachListingImageUrls(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  apps: MarketplaceApp[],
) {
  const paths = [
    ...new Set(
      apps.flatMap((app) => [app.cover_image_path, ...app.gallery_images.map((image) => image.path)].filter((path): path is string => Boolean(path))),
    ),
  ];
  if (paths.length === 0) return apps;

  const urls = new Map<string, string>();
  try {
    for (let index = 0; index < paths.length; index += 100) {
      const batch = paths.slice(index, index + 100);
      const { data, error } = await supabase.storage.from(LISTING_IMAGES_BUCKET).createSignedUrls(batch, SIGNED_URL_TTL_SECONDS);
      if (error) {
        console.warn("Failed to sign listing images", error.message);
        continue;
      }
      for (const item of data ?? []) {
        if (item.path && item.signedUrl && !item.error) {
          urls.set(item.path, item.signedUrl);
        }
      }
    }
  } catch (error) {
    console.warn("Failed to sign listing images", error);
    return apps;
  }

  return apps.map((app) => ({
    ...app,
    cover_image_url: app.cover_image_path ? (urls.get(app.cover_image_path) ?? null) : null,
    gallery_images: app.gallery_images.map((image) => ({
      ...image,
      url: urls.get(image.path) ?? null,
    })),
  }));
}

export type ListAppsFilters = {
  query?: string;
  category?: string;
  builtWith?: string;
  openSource?: boolean;
  selfHosted?: boolean;
  featured?: boolean;
  status?: string;
};

export async function listApps(filters: ListAppsFilters = {}): Promise<MarketplaceApp[]> {
  const { localFixturesEnabled, LOCAL_FIXTURE_LISTING } = await import("@/lib/local-fixtures");
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const samples = filterSampleListings(filters);
    return localFixturesEnabled() ? [LOCAL_FIXTURE_LISTING, ...samples] : samples;
  }

  const { data, error } = await selectApps((select) => {
    let query = supabase.from("apps").select(select).order("featured", { ascending: false }).order("created_at", {
      ascending: false,
    });

    const status = filters.status?.trim();
    if (status && status !== "all") {
      query = query.eq("status", status);
    } else {
      query = query.in("status", [...PUBLIC_APP_STATUSES]);
    }

    const category = filters.category?.trim();
    const builtWith = filters.builtWith?.trim() || (category && isMarketplaceProvider(category) ? category : "");
    if (category && category !== "All" && !isMarketplaceProvider(category)) {
      query = query.eq("category", category);
    }

    if (builtWith) {
      const quoted = `"${builtWith.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
      const tagClauses = [`tags.cs.{${quoted}}`];
      if (builtWith === "OpenAI") {
        tagClauses.push(`tags.cs.{"GPT"}`, `tags.cs.{"ChatGPT"}`);
      }
      if (select.includes("built_with")) {
        query = query.or([`built_with.cs.{${quoted}}`, ...tagClauses].join(","));
      } else {
        query = query.or(tagClauses.join(","));
      }
    }

    if (filters.openSource) {
      if (!select.includes("source_kind")) {
        query = query.eq("id", "00000000-0000-4000-8000-000000000000");
      } else {
        query = query.in("source_kind", ["open_source", "open_weight"]);
      }
    }

    if (filters.selfHosted) {
      if (!select.includes("hosting_model")) {
        query = query.eq("id", "00000000-0000-4000-8000-000000000000");
      } else {
        query = query.in("hosting_model", ["self_hosted", "both"]);
      }
    }

    const search = filters.query?.trim();
    if (search) {
      const clause = select.includes("built_with")
        ? marketplaceSearchOrFilter(search)
        : marketplaceSearchOrFilterLegacy(search);
      if (clause) {
        query = query.or(clause);
      }
    }

    if (filters.featured) {
      query = query.eq("featured", true);
    }

    return query;
  });
  if (error) {
    console.warn("Failed to list apps", error.message);
    return filterSampleListings(filters);
  }

  return attachListingImageUrls(supabase, ((data ?? []) as AppRow[]).map(mapAppRow));
}

export async function getAppBySlug(slug: string): Promise<MarketplaceApp | null> {
  const { localFixturesEnabled, LOCAL_FIXTURE_LISTING } = await import("@/lib/local-fixtures");
  if (localFixturesEnabled() && slug === LOCAL_FIXTURE_LISTING.slug) {
    return LOCAL_FIXTURE_LISTING;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return sampleListingBySlug(slug);
  }

  const { data, error } = await selectApps((select) => supabase.from("apps").select(select).eq("slug", slug).maybeSingle());
  if (error) {
    console.warn("Failed to load app", error.message);
    return sampleListingBySlug(slug);
  }

  if (!data) return null;
  const [app] = await attachListingImageUrls(supabase, [mapAppRow(data as AppRow)]);
  return app ?? null;
}

export async function listCreatorApps(creatorId: string): Promise<MarketplaceApp[]> {
  const { localFixtureSessionActive, LOCAL_FIXTURE_LISTING } = await import("@/lib/local-fixtures");
  if ((await localFixtureSessionActive()) && creatorId === LOCAL_FIXTURE_LISTING.creator_id) {
    return [LOCAL_FIXTURE_LISTING];
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return [];
  }

  const { data, error } = await selectApps((select) =>
    supabase.from("apps").select(select).eq("creator_id", creatorId).order("created_at", { ascending: false }),
  );

  if (error) {
    console.warn("Failed to list creator apps", error.message);
    return [];
  }

  return attachListingImageUrls(supabase, ((data ?? []) as AppRow[]).map(mapAppRow));
}
