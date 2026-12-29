import { NextResponse } from "next/server";
import { LOCAL_FIXTURE_COOKIE, localFixturesEnabled } from "@/lib/local-fixtures";

export async function GET(request: Request) {
  if (!localFixturesEnabled()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const next = url.searchParams.get("next");
  const response = NextResponse.redirect(new URL(next?.startsWith("/") ? next : "/dashboard", url.origin));
  response.cookies.set(LOCAL_FIXTURE_COOKIE, "1", { httpOnly: true, sameSite: "lax", path: "/" });
  return response;
}
