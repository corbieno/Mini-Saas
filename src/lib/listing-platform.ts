/**
 * Built-with platforms and optional source details for marketplace listings.
 *
 * Categories stay workflow labels (`Sales Ops`, `Inbox`, …). Platforms live on
 * `apps.built_with`. `apps.tags` is unchanged so collaboration matching (PR #4)
 * can keep using category + tags.
 *
 * Future paid delivery (downloads, license keys) can add columns beside these
 * fields. `repository_url` is public listing metadata, not a gated download.
 */

export const LISTING_PLATFORMS = [
  "Grok",
  "Claude",
  "OpenAI",
  "Gemini",
  "Llama",
  "Mistral",
  "DeepSeek",
  "Qwen",
  "Ollama",
  "Hugging Face",
  "LangChain",
  "n8n",
  "Flowise",
] as const;

export type ListingPlatform = (typeof LISTING_PLATFORMS)[number];

export const SOURCE_KINDS = ["open_source", "open_weight"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export const HOSTING_MODELS = ["hosted", "self_hosted", "both"] as const;
export type HostingModel = (typeof HOSTING_MODELS)[number];

export const MAX_BUILT_WITH = 12;
export const MAX_PLATFORM_NAME_LENGTH = 40;
export const MAX_LICENSE_LENGTH = 80;
export const MAX_REPOSITORY_URL_LENGTH = 500;

export const PLATFORM_NAME_ERROR = "Each platform name must be 1–40 characters and cannot be a URL.";
export const BUILT_WITH_LIMIT_ERROR = "Choose up to 12 platforms.";
export const NO_AI_WITH_PLATFORMS_ERROR = "No AI listings cannot also name a platform.";
export const REPOSITORY_URL_ERROR = "Repository URL must be a public http(s) link.";
export const LICENSE_ERROR = "License must be 80 characters or fewer.";
export const SOURCE_KIND_ERROR = "Source must be open source, open-weight, or left blank.";
export const HOSTING_MODEL_ERROR = "Hosting must be creator-hosted, self-hosted, both, or left blank.";

const PLATFORM_ALIASES: Record<string, ListingPlatform> = {
  grok: "Grok",
  xai: "Grok",
  claude: "Claude",
  anthropic: "Claude",
  openai: "OpenAI",
  gpt: "OpenAI",
  chatgpt: "OpenAI",
  gemini: "Gemini",
  google: "Gemini",
  llama: "Llama",
  "meta llama": "Llama",
  mistral: "Mistral",
  deepseek: "DeepSeek",
  qwen: "Qwen",
  ollama: "Ollama",
  "hugging face": "Hugging Face",
  huggingface: "Hugging Face",
  hf: "Hugging Face",
  langchain: "LangChain",
  n8n: "n8n",
  flowise: "Flowise",
};

export type ListingPlatformFields = {
  built_with: string[];
  no_ai: boolean;
  source_kind: SourceKind | null;
  repository_url: string | null;
  license: string | null;
  hosting_model: HostingModel | null;
};

export const EMPTY_PLATFORM_FIELDS: ListingPlatformFields = {
  built_with: [],
  no_ai: false,
  source_kind: null,
  repository_url: null,
  license: null,
  hosting_model: null,
};

export function isListingPlatform(value: string): value is ListingPlatform {
  return (LISTING_PLATFORMS as readonly string[]).includes(value);
}

export function isSourceKind(value: string): value is SourceKind {
  return (SOURCE_KINDS as readonly string[]).includes(value);
}

export function isHostingModel(value: string): value is HostingModel {
  return (HOSTING_MODELS as readonly string[]).includes(value);
}

export function isMissingListingPlatformColumn(message: string) {
  return /built_with|no_ai|source_kind|repository_url|license|hosting_model/i.test(message);
}

export function canonicalizePlatformName(value: string): string | null {
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  const alias = PLATFORM_ALIASES[trimmed.toLowerCase()];
  if (alias) return alias;
  const known = LISTING_PLATFORMS.find((name) => name.toLowerCase() === trimmed.toLowerCase());
  return known ?? trimmed;
}

export function inferBuiltWithFromTags(tags: string[] | null | undefined): string[] {
  const inferred: string[] = [];
  for (const tag of tags ?? []) {
    const canonical = canonicalizePlatformName(tag);
    if (!canonical) continue;
    const known = isListingPlatform(canonical) || PLATFORM_ALIASES[tag.trim().toLowerCase()];
    if (!known) continue;
    if (!inferred.some((item) => item.toLowerCase() === canonical.toLowerCase())) {
      inferred.push(canonical);
    }
  }
  return inferred;
}

export function resolveBuiltWith(input: {
  built_with?: string[] | null;
  no_ai?: boolean | null;
  tags?: string[] | null;
}): string[] {
  if (input.no_ai) return [];
  const stored = (input.built_with ?? []).filter((item) => typeof item === "string" && item.trim());
  if (stored.length > 0) return stored;
  return inferBuiltWithFromTags(input.tags);
}

export function isSafeHttpUrl(value: string) {
  if (!value || value.length > MAX_REPOSITORY_URL_LENGTH) return false;
  if (/\s/.test(value)) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    if (url.username || url.password) return false;
    if (!url.hostname) return false;
    return true;
  } catch {
    return false;
  }
}

function uniquePlatforms(values: string[]) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

export function parseBuiltWith(value: unknown) {
  if (value == null) return { ok: true as const, builtWith: [] as string[] };
  if (!Array.isArray(value)) {
    return { ok: false as const, error: "Built-with must be a list of platform names." };
  }

  const builtWith: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") {
      return { ok: false as const, error: PLATFORM_NAME_ERROR };
    }
    const canonical = canonicalizePlatformName(entry);
    if (!canonical) continue;
    if (canonical.length > MAX_PLATFORM_NAME_LENGTH) {
      return { ok: false as const, error: PLATFORM_NAME_ERROR };
    }
    if (/^https?:\/\//i.test(canonical) || /[<>]/.test(canonical)) {
      return { ok: false as const, error: PLATFORM_NAME_ERROR };
    }
    builtWith.push(canonical);
  }

  const unique = uniquePlatforms(builtWith);
  if (unique.length > MAX_BUILT_WITH) {
    return { ok: false as const, error: BUILT_WITH_LIMIT_ERROR };
  }
  return { ok: true as const, builtWith: unique };
}

export function readListingPlatformWrite(body: Record<string, unknown>) {
  const parsedBuiltWith = parseBuiltWith(body.built_with);
  if (!parsedBuiltWith.ok) return parsedBuiltWith;

  const noAi = body.no_ai === true || body.no_ai === "true" || body.no_ai === "on";
  if (noAi && parsedBuiltWith.builtWith.length > 0) {
    return { ok: false as const, error: NO_AI_WITH_PLATFORMS_ERROR };
  }

  let sourceKind: SourceKind | null = null;
  if (body.source_kind != null && body.source_kind !== "") {
    if (typeof body.source_kind !== "string" || !isSourceKind(body.source_kind)) {
      return { ok: false as const, error: SOURCE_KIND_ERROR };
    }
    sourceKind = body.source_kind;
  }

  let repositoryUrl: string | null = null;
  if (typeof body.repository_url === "string" && body.repository_url.trim()) {
    const trimmed = body.repository_url.trim();
    if (!isSafeHttpUrl(trimmed)) {
      return { ok: false as const, error: REPOSITORY_URL_ERROR };
    }
    repositoryUrl = trimmed;
  } else if (body.repository_url != null && body.repository_url !== "") {
    return { ok: false as const, error: REPOSITORY_URL_ERROR };
  }

  let license: string | null = null;
  if (typeof body.license === "string" && body.license.trim()) {
    const trimmed = body.license.trim();
    if (trimmed.length > MAX_LICENSE_LENGTH) {
      return { ok: false as const, error: LICENSE_ERROR };
    }
    license = trimmed;
  }

  let hostingModel: HostingModel | null = null;
  if (body.hosting_model != null && body.hosting_model !== "") {
    if (typeof body.hosting_model !== "string" || !isHostingModel(body.hosting_model)) {
      return { ok: false as const, error: HOSTING_MODEL_ERROR };
    }
    hostingModel = body.hosting_model;
  }

  const value: ListingPlatformFields = {
    built_with: noAi ? [] : parsedBuiltWith.builtWith,
    no_ai: noAi,
    source_kind: sourceKind,
    repository_url: repositoryUrl,
    license,
    hosting_model: hostingModel,
  };
  return { ok: true as const, value };
}

export function listingPlatformWriteFromForm(input: {
  builtWith: string[];
  noAi: boolean;
  sourceKind: string;
  repositoryUrl: string;
  license: string;
  hostingModel: string;
}) {
  return readListingPlatformWrite({
    built_with: input.noAi ? [] : input.builtWith,
    no_ai: input.noAi,
    source_kind: input.sourceKind,
    repository_url: input.repositoryUrl,
    license: input.license,
    hosting_model: input.hostingModel,
  });
}

export function sourceKindLabel(kind: SourceKind | null | undefined) {
  if (kind === "open_source") return "Open source";
  if (kind === "open_weight") return "Open-weight";
  return null;
}

export function hostingModelLabel(model: HostingModel | null | undefined) {
  if (model === "hosted") return "Hosted by creator";
  if (model === "self_hosted") return "Self-hosted";
  if (model === "both") return "Hosted or self-hosted";
  return null;
}

export function isOpenSourceListing(kind: SourceKind | null | undefined) {
  return kind === "open_source" || kind === "open_weight";
}

export function isSelfHostedListing(model: HostingModel | null | undefined) {
  return model === "self_hosted" || model === "both";
}

export function visibleListingTags(tags: string[], builtWith: string[]) {
  const platforms = new Set(builtWith.map((item) => item.toLowerCase()));
  return tags.filter((tag) => {
    const canonical = canonicalizePlatformName(tag);
    if (canonical && platforms.has(canonical.toLowerCase())) return false;
    if (isListingPlatform(tag) || PLATFORM_ALIASES[tag.trim().toLowerCase()]) return false;
    return true;
  });
}

export function listingMatchesBuiltWith(
  listing: { built_with: string[]; tags: string[]; no_ai: boolean },
  platform: string,
) {
  const wanted = canonicalizePlatformName(platform);
  if (!wanted) return false;
  return resolveBuiltWith(listing).some((item) => item.toLowerCase() === wanted.toLowerCase());
}
