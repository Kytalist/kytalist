/**
 * Daily unique-visitor counting for the proxy (see COUNTRY_ADMIN_CONTRACT.md).
 *
 * One browser counts once per UTC day: the `ky_seen` cookie holds the UTC date
 * it was last counted. The country recorded is the physical one from the
 * geo headers (Cloudflare `cf-ipcountry`, then Vercel), never the
 * `ky_country` preference; "XX" when unknown.
 * Tracking is off entirely (no API call, no cookie) when `TRACK_SECRET` is
 * empty.
 */
import type { NextRequest, NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/api/client";
import { geoCountryFromHeaders } from "@/lib/countries";

export const SEEN_COOKIE = "ky_seen";
/** Two days, so a cookie from "yesterday" is still readable and compared. */
const SEEN_COOKIE_MAX_AGE = 60 * 60 * 24 * 2;
const TRACK_TIMEOUT_MS = 2000;
const UNKNOWN_COUNTRY = "XX";

const BOT_UA =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|monitor/i;

function trackSecret(): string {
  return (process.env["TRACK_SECRET"] ?? "").trim();
}

/** Today's UTC date as YYYY-MM-DD. */
export function utcDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Whether this request is a real page view that may be counted. */
export function isCountableRequest(request: NextRequest): boolean {
  if (request.method !== "GET") return false;
  const h = request.headers;
  if (BOT_UA.test(h.get("user-agent") ?? "")) return false;
  if (h.has("next-router-prefetch")) return false;
  if ((h.get("purpose") ?? "").toLowerCase() === "prefetch") return false;
  if ((h.get("sec-purpose") ?? "").toLowerCase().includes("prefetch")) {
    return false;
  }
  if (h.get("rsc") === "1") return false;
  return true;
}

/** Physical visitor country from the geo header, or "XX". */
export function visitorCountry(request: NextRequest): string {
  return (
geoCountryFromHeaders(request.headers) ?? UNKNOWN_COUNTRY
  );
}

/** POST one visit. Never rejects: errors and timeouts are swallowed. */
async function reportVisit(country: string, secret: string): Promise<void> {
  try {
    const base = getApiBaseUrl().replace(/\/+$/, "");
    const res = await fetch(`${base}/track/visit`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-track-secret": secret,
      },
      body: JSON.stringify({ country }),
      signal: AbortSignal.timeout(TRACK_TIMEOUT_MS),
      cache: "no-store",
    });
    // Drain the (empty) body so the connection can be reused.
    await res.body?.cancel().catch(() => {});
  } catch {
    /* tracking must never affect the page */
  }
}

/**
 * Counts the visit if this browser hasn't been counted today. Sets `ky_seen`
 * on `response` and returns the background report promise (pass it to
 * `event.waitUntil`), or null when nothing is reported.
 */
export function trackVisit(
  request: NextRequest,
  response: NextResponse,
): Promise<void> | null {
  const secret = trackSecret();
  if (!secret) return null;
  if (!isCountableRequest(request)) return null;

  const today = utcDay();
  if (request.cookies.get(SEEN_COOKIE)?.value === today) return null;

  response.cookies.set(SEEN_COOKIE, today, {
    path: "/",
    maxAge: SEEN_COOKIE_MAX_AGE,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  return reportVisit(visitorCountry(request), secret);
}
