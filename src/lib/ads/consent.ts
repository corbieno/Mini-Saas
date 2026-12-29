export const AD_CONSENT_COOKIE = "mini_saas_ad_consent";

export type AdConsentValue = "granted" | "denied";

export function parseAdConsent(value: string | undefined | null): AdConsentValue | null {
  if (value === "granted" || value === "denied") {
    return value;
  }
  return null;
}

export function adsMayLoad(input: { requiresConsent: boolean; consent: AdConsentValue | null }) {
  if (!input.requiresConsent) {
    return true;
  }
  return input.consent === "granted";
}
