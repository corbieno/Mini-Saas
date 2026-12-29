/**
 * Ad providers are server-configured. No provider has been chosen yet.
 * The development placeholder is allowed only outside production, and only
 * when AD_PROVIDER=dev-placeholder, so tests and screenshots can show the slot.
 */

export const AD_PROVIDER_ENV = "AD_PROVIDER";
export const AD_SCRIPT_SRC_ENV = "AD_PROVIDER_SCRIPT_SRC";
export const AD_SLOT_ID_ENV = "AD_PROVIDER_SLOT_ID";

export const DEV_PLACEHOLDER_PROVIDER = "dev-placeholder";

/** Hosts allowed to serve third-party ad scripts. Empty until the owner picks a provider. */
export const AD_SCRIPT_ALLOWLIST: readonly string[] = [];

export type AdProviderId = typeof DEV_PLACEHOLDER_PROVIDER | (string & {});

export type AdProviderConfig = {
  id: AdProviderId;
  label: string;
  requiresConsent: boolean;
  scriptSrc: string | null;
  slotId: string | null;
  developmentOnly: boolean;
};

function isProduction() {
  return process.env.NODE_ENV === "production";
}

export function hostnameAllowed(src: string, allowlist: readonly string[] = AD_SCRIPT_ALLOWLIST) {
  try {
    const url = new URL(src);
    if (url.protocol !== "https:") return false;
    return allowlist.includes(url.hostname);
  } catch {
    return false;
  }
}

export function getAdProviderConfig(): AdProviderConfig | null {
  const raw = process.env[AD_PROVIDER_ENV]?.trim();
  if (!raw) {
    return null;
  }

  if (raw === DEV_PLACEHOLDER_PROVIDER) {
    if (isProduction()) {
      return null;
    }
    return {
      id: DEV_PLACEHOLDER_PROVIDER,
      label: "Development placeholder",
      requiresConsent: false,
      scriptSrc: null,
      slotId: "dev-placeholder",
      developmentOnly: true,
    };
  }

  const scriptSrc = process.env[AD_SCRIPT_SRC_ENV]?.trim() || null;
  if (scriptSrc && !hostnameAllowed(scriptSrc)) {
    return null;
  }

  return {
    id: raw,
    label: raw,
    requiresConsent: true,
    scriptSrc,
    slotId: process.env[AD_SLOT_ID_ENV]?.trim() || null,
    developmentOnly: false,
  };
}

export function isAdOptionAvailable() {
  return getAdProviderConfig() !== null;
}

export function listingShowsAds(feePlan: string | null | undefined) {
  return feePlan === "ad_option" && isAdOptionAvailable();
}
