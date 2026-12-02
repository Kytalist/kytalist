/**
 * Returns the URL only when it is an absolute http(s) URL. Submission URLs
 * come from scraped pages, so anything else (e.g. `javascript:`) is dropped.
 */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

/** Hostname for compact link labels; falls back to the raw value. */
export function urlHost(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return value;
  }
}
