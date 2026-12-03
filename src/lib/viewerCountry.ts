/**
 * Server-side lookup of the visitor's country (ISO-2, uppercase).
 *
 * Order: `x-viewer-country` request header (set by `src/proxy.ts` so the very
 * first render sees a freshly detected country) → `ky_country` cookie →
 * `DEFAULT_VIEWER_COUNTRY` env → "BD".
 *
 * Calling this makes the route render dynamically (it reads request data).
 */
import { cookies, headers } from "next/headers";
import {
  COUNTRY_COOKIE,
  FALLBACK_VIEWER_COUNTRY,
  VIEWER_COUNTRY_HEADER,
  normalizeCountryCode,
} from "./countries";

/** `DEFAULT_VIEWER_COUNTRY` if valid, else "BD". Server only. */
export function getDefaultViewerCountry(): string {
  return (
    normalizeCountryCode(process.env["DEFAULT_VIEWER_COUNTRY"]) ??
    FALLBACK_VIEWER_COUNTRY
  );
}

export async function getViewerCountry(): Promise<string> {
  const fromHeader = normalizeCountryCode(
    (await headers()).get(VIEWER_COUNTRY_HEADER),
  );
  if (fromHeader) return fromHeader;

  const fromCookie = normalizeCountryCode(
    (await cookies()).get(COUNTRY_COOKIE)?.value,
  );
  if (fromCookie) return fromCookie;

  return getDefaultViewerCountry();
}
