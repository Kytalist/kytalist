import { NextResponse } from "next/server";
import type { NextFetchEvent, NextRequest } from "next/server";
import {
  COUNTRY_COOKIE,
  COUNTRY_COOKIE_MAX_AGE,
  FALLBACK_VIEWER_COUNTRY,
  VIEWER_COUNTRY_HEADER,
  normalizeCountryCode,
} from "@/lib/countries";
import { trackVisit } from "@/lib/visitTracking";

/**
 * Detects the visitor's country and keeps it in the `ky_country` cookie.
 *
 * Precedence:
 *   1. `?viewerCountry=XX` (dev/testing override) → set cookie, redirect
 *      without it. (`?country=` is always the explorer's country *filter*.)
 *   2. Existing `ky_country` cookie (the visitor's choice).
 *   3. `x-vercel-ip-country` header (Vercel geo; "XX"/"T1" count as unknown).
 *   4. `DEFAULT_VIEWER_COUNTRY` env, then "BD".
 *
 * The resolved code is forwarded as the `x-viewer-country` request header so
 * the first render sees it even before the browser stores the cookie.
 *
 * It also counts daily unique visitors (`ky_seen` cookie, see
 * `@/lib/visitTracking`). The `?viewerCountry=` redirect is not counted; the
 * follow-up request it redirects to is.
 */

function defaultCountry(): string {
  return (
    normalizeCountryCode(process.env["DEFAULT_VIEWER_COUNTRY"]) ??
    FALLBACK_VIEWER_COUNTRY
  );
}

function setCountryCookie(response: NextResponse, country: string): void {
  response.cookies.set(COUNTRY_COOKIE, country, {
    path: "/",
    maxAge: COUNTRY_COOKIE_MAX_AGE,
    sameSite: "lax",
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
  });
}

export function proxy(request: NextRequest, event: NextFetchEvent) {
  const { nextUrl } = request;

  // 1. Explicit override via query param.
  if (nextUrl.searchParams.has("viewerCountry")) {
    const override = normalizeCountryCode(nextUrl.searchParams.get("viewerCountry"));
    const target = nextUrl.clone();
    target.searchParams.delete("viewerCountry");
    const response = NextResponse.redirect(target);
    if (override) setCountryCookie(response, override);
    return response;
  }

  // 2–4. Cookie → Vercel geo header → env default.
  const rawCookie = request.cookies.get(COUNTRY_COOKIE)?.value;
  const fromCookie = normalizeCountryCode(rawCookie);
  const fromGeo = normalizeCountryCode(
    request.headers.get("x-vercel-ip-country"),
  );
  const country = fromCookie ?? fromGeo ?? defaultCountry();

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(VIEWER_COUNTRY_HEADER, country);
  const response = NextResponse.next({ request: { headers: requestHeaders } });

  // Persist detected/normalized values. The env fallback is not persisted so a
  // one-off missing geo header doesn't pin the visitor to the default for a year.
  if (rawCookie !== country && (fromCookie || fromGeo)) {
    setCountryCookie(response, country);
  }

  const visit = trackVisit(request, response);
  if (visit) event.waitUntil(visit);

  return response;
}

export const config = {
  matcher: [
    /*
     * Site pages only. Skip:
     * - /admin, /api, /_next (static, image, data)
     * - favicon and any path with a file extension (public assets)
     */
    "/((?!admin|api|_next|favicon\\.ico|.*\\..*).*)",
  ],
};
