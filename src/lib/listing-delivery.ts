import { isSafeHttpUrl } from "./listing-platform.ts";

export const LISTING_DELIVERIES_BUCKET = "listing-deliveries";
export const DELIVERY_FILE_MAX_BYTES = 50 * 1024 * 1024;
export const DELIVERY_SIGNED_URL_TTL_SECONDS = 60;
export const MAX_DELIVERY_INSTRUCTIONS = 2000;
export const MAX_INSTALL_GUIDE = 4000;

export type ListingDeliveryDraft = {
  hostedEnabled: boolean;
  hostedUrl: string;
  fileEnabled: boolean;
  filePath: string | null;
  fileName: string | null;
  repoEnabled: boolean;
  repoUrl: string;
  installGuide: string;
  instructions: string;
};

export type ListingDeliveryRecord = {
  app_id: string;
  hosted_enabled: boolean;
  hosted_url: string | null;
  file_enabled: boolean;
  file_path: string | null;
  file_name: string | null;
  repo_enabled: boolean;
  repo_url: string | null;
  install_guide: string | null;
  instructions: string | null;
};

export const EMPTY_DELIVERY_DRAFT: ListingDeliveryDraft = {
  hostedEnabled: true,
  hostedUrl: "",
  fileEnabled: false,
  filePath: null,
  fileName: null,
  repoEnabled: false,
  repoUrl: "",
  installGuide: "",
  instructions: "",
};

export function deliveryDraftFromRecord(record: ListingDeliveryRecord | null | undefined): ListingDeliveryDraft {
  if (!record) return { ...EMPTY_DELIVERY_DRAFT };
  return {
    hostedEnabled: Boolean(record.hosted_enabled),
    hostedUrl: record.hosted_url ?? "",
    fileEnabled: Boolean(record.file_enabled),
    filePath: record.file_path,
    fileName: record.file_name,
    repoEnabled: Boolean(record.repo_enabled),
    repoUrl: record.repo_url ?? "",
    installGuide: record.install_guide ?? "",
    instructions: record.instructions ?? "",
  };
}

export function deliveryReadiness(draft: ListingDeliveryDraft): { ready: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const hostedUrl = draft.hostedUrl.trim();
  const repoUrl = draft.repoUrl.trim();
  const guide = draft.installGuide.trim();

  if (!draft.hostedEnabled && !draft.fileEnabled && !draft.repoEnabled) {
    reasons.push("Choose at least one delivery method: a hosted link, a downloadable file, or a repo / install guide.");
  }

  if (draft.hostedEnabled && !isSafeHttpUrl(hostedUrl)) {
    reasons.push("Hosted delivery needs an http or https link with no username or password.");
  }

  if (draft.fileEnabled && !draft.filePath) {
    reasons.push("File delivery needs an uploaded file.");
  }

  if (draft.repoEnabled && !isSafeHttpUrl(repoUrl) && guide.length === 0) {
    reasons.push("Repo delivery needs a repository link, an install guide, or both.");
  }

  if (draft.repoEnabled && repoUrl && !isSafeHttpUrl(repoUrl)) {
    reasons.push("Repository links must be http or https with no username or password.");
  }

  if (draft.instructions.length > MAX_DELIVERY_INSTRUCTIONS) {
    reasons.push(`Setup instructions must be ${MAX_DELIVERY_INSTRUCTIONS} characters or fewer.`);
  }

  if (draft.installGuide.length > MAX_INSTALL_GUIDE) {
    reasons.push(`The install guide must be ${MAX_INSTALL_GUIDE} characters or fewer.`);
  }

  return { ready: reasons.length === 0, reasons };
}

export function isMissingDeliveryRelation(message: string) {
  return /listing_deliveries|delivery_ready|license_keys|listing-deliveries|schema cache|does not exist|could not find/i.test(
    message,
  );
}

export function deliveryFilePath(appId: string, fileName: string) {
  const safe = fileName.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "app-file";
  return `${appId}/${safe}`;
}
