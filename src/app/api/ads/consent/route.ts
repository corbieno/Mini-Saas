import { NextResponse } from "next/server";
import { AD_CONSENT_COOKIE, parseAdConsent } from "@/lib/ads/consent";

export async function POST(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const consent = parseAdConsent(typeof body.consent === "string" ? body.consent : null);
  if (!consent) {
    return NextResponse.json({ error: "Choose allow or decline." }, { status: 400 });
  }

  const response = NextResponse.json({ ok: true, consent });
  response.cookies.set(AD_CONSENT_COOKIE, consent, {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return response;
}
