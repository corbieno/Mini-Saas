import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function generateLicenseKey() {
  return `ms_${randomBytes(24).toString("base64url")}`;
}

export function hashLicenseKey(key: string) {
  return createHash("sha256").update(key.trim()).digest("hex");
}

export function licenseKeysMatch(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
