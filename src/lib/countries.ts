/**
 * Country helpers shared by server and client code (no Node-only APIs).
 *
 * Countries are stored as ISO 3166-1 alpha-2 codes (uppercase). Names come
 * from `Intl.DisplayNames`, with a few overrides (e.g. TR → "Türkiye").
 */

/** All ISO 3166-1 alpha-2 codes, uppercase. */
export const COUNTRY_CODES: string[] = [
  "AD", "AE", "AF", "AG", "AI", "AL", "AM", "AO", "AQ", "AR", "AS", "AT",
  "AU", "AW", "AX", "AZ", "BA", "BB", "BD", "BE", "BF", "BG", "BH", "BI",
  "BJ", "BL", "BM", "BN", "BO", "BQ", "BR", "BS", "BT", "BV", "BW", "BY",
  "BZ", "CA", "CC", "CD", "CF", "CG", "CH", "CI", "CK", "CL", "CM", "CN",
  "CO", "CR", "CU", "CV", "CW", "CX", "CY", "CZ", "DE", "DJ", "DK", "DM",
  "DO", "DZ", "EC", "EE", "EG", "EH", "ER", "ES", "ET", "FI", "FJ", "FK",
  "FM", "FO", "FR", "GA", "GB", "GD", "GE", "GF", "GG", "GH", "GI", "GL",
  "GM", "GN", "GP", "GQ", "GR", "GS", "GT", "GU", "GW", "GY", "HK", "HM",
  "HN", "HR", "HT", "HU", "ID", "IE", "IL", "IM", "IN", "IO", "IQ", "IR",
  "IS", "IT", "JE", "JM", "JO", "JP", "KE", "KG", "KH", "KI", "KM", "KN",
  "KP", "KR", "KW", "KY", "KZ", "LA", "LB", "LC", "LI", "LK", "LR", "LS",
  "LT", "LU", "LV", "LY", "MA", "MC", "MD", "ME", "MF", "MG", "MH", "MK",
  "ML", "MM", "MN", "MO", "MP", "MQ", "MR", "MS", "MT", "MU", "MV", "MW",
  "MX", "MY", "MZ", "NA", "NC", "NE", "NF", "NG", "NI", "NL", "NO", "NP",
  "NR", "NU", "NZ", "OM", "PA", "PE", "PF", "PG", "PH", "PK", "PL", "PM",
  "PN", "PR", "PS", "PT", "PW", "PY", "QA", "RE", "RO", "RS", "RU", "RW",
  "SA", "SB", "SC", "SD", "SE", "SG", "SH", "SI", "SJ", "SK", "SL", "SM",
  "SN", "SO", "SR", "SS", "ST", "SV", "SX", "SY", "SZ", "TC", "TD", "TF",
  "TG", "TH", "TJ", "TK", "TL", "TM", "TN", "TO", "TR", "TT", "TV", "TW",
  "TZ", "UA", "UG", "UM", "US", "UY", "UZ", "VA", "VC", "VE", "VG", "VI",
  "VN", "VU", "WF", "WS", "YE", "YT", "ZA", "ZM", "ZW",
];

const COUNTRY_CODE_SET = new Set(COUNTRY_CODES);

/** Default when the visitor's country is unknown. */
export const FALLBACK_VIEWER_COUNTRY = "BD";

/** Cookie holding the visitor's chosen/detected country. */
export const COUNTRY_COOKIE = "ky_country";

/**
 * Set to "1" when the visitor picked a country themselves (header picker or
 * `?viewerCountry=`). Only then does `ky_country` beat geo detection; a
 * merely *detected* cookie is re-checked against geo on every request, so a
 * wrong early detection (or a VPN session) doesn't stick for a year.
 */
export const COUNTRY_CHOICE_COOKIE = "ky_country_set";

/** Cookie lifetime: one year, in seconds. */
export const COUNTRY_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Request header the proxy forwards so the first render sees the country. */
export const VIEWER_COUNTRY_HEADER = "x-viewer-country";

/** True for a known ISO-2 code in canonical uppercase form. */
export function isCountryCode(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[A-Z]{2}$/.test(value) &&
    COUNTRY_CODE_SET.has(value)
  );
}

/** Uppercase + validate; returns null for anything that isn't a known code. */
export function normalizeCountryCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const upper = value.trim().toUpperCase();
  return isCountryCode(upper) ? upper : null;
}

const NAME_OVERRIDES: Record<string, string> = {
  TR: "Türkiye",
};

let displayNames: Intl.DisplayNames | null | undefined;

function getDisplayNames(): Intl.DisplayNames | null {
  if (displayNames !== undefined) return displayNames;
  try {
    displayNames = new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    displayNames = null;
  }
  return displayNames;
}

/** English display name for an ISO-2 code; falls back to the code itself. */
export function countryName(code: string): string {
  const upper = (code ?? "").trim().toUpperCase();
  if (!upper) return "";
  const override = NAME_OVERRIDES[upper];
  if (override) return override;
  try {
    return getDisplayNames()?.of(upper) ?? upper;
  } catch {
    return upper;
  }
}

/** Regional-indicator flag emoji for an ISO-2 code ("" if not two letters). */
export function countryFlag(code: string): string {
  const upper = (code ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return "";
  const base = 0x1f1e6 - "A".charCodeAt(0);
  return String.fromCodePoint(
    base + upper.charCodeAt(0),
    base + upper.charCodeAt(1),
  );
}

/** Whether an event takes place in the viewer's country. */
export function isLocal(
  item: { country?: string | null },
  viewer: string,
): boolean {
  if (!item.country || !viewer) return false;
  return item.country.toUpperCase() === viewer.toUpperCase();
}

export type LocationBadge = {
  kind: "local" | "international" | "online";
  label: string;
};

/**
 * Location chip for a card, relative to the viewer.
 * - local         → "In <name>" (not rendered on cards by default)
 * - international → "International · <flag> <name>"
 * - online (null) → "Online"
 */
export function locationBadge(
  item: { country?: string | null; international?: boolean },
  viewer: string,
): LocationBadge {
  // `country` missing entirely (undefined) means an API build from before
  // country support — fall back to the legacy flag instead of calling every
  // event "Online". Only an explicit null means online / worldwide.
  if (item.country === undefined) {
    return item.international
      ? { kind: "international", label: "International" }
      : { kind: "local", label: "" };
  }
  const country = item.country?.trim().toUpperCase();
  if (!country) return { kind: "online", label: "Online" };
  const name = countryName(country);
  if (isLocal({ country }, viewer)) {
    return { kind: "local", label: `In ${name}` };
  }
  const flag = countryFlag(country);
  return {
    kind: "international",
    label: `International · ${flag ? `${flag} ` : ""}${name}`,
  };
}

/**
 * The visitor's physical country from request geo headers, or null.
 *
 * The site sits behind Cloudflare, so Vercel only sees Cloudflare's edge IP
 * and `x-vercel-ip-country` reports the *edge* location (e.g. NL for a
 * visitor in Türkiye routed via Amsterdam). Cloudflare's `cf-ipcountry`
 * carries the real visitor country, so it wins; Vercel's header is the
 * fallback for traffic that reaches Vercel directly. "XX"/"T1" → null.
 */
export function geoCountryFromHeaders(headers: Headers): string | null {
  return (
    normalizeCountryCode(headers.get("cf-ipcountry")) ??
    normalizeCountryCode(headers.get("x-vercel-ip-country"))
  );
}
