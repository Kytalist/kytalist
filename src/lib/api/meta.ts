import { apiGet } from "./client";
import { normalizeCountryCode } from "../countries";
import type { ItemResponse, Meta } from "./types";

export async function getMeta(): Promise<Meta> {
  const res = await apiGet<ItemResponse<Meta>>("/meta");
  const meta = res.data;
  // `countries` is newer than the rest of the payload; tolerate an older API.
  const countries = Array.isArray(meta.countries)
    ? [
        ...new Set(
          meta.countries
            .map((c) => normalizeCountryCode(c))
            .filter((c): c is string => c !== null),
        ),
      ].sort()
    : [];
  return { ...meta, countries };
}

export async function getMetaCounts(): Promise<Record<string, number>> {
  const res = await apiGet<ItemResponse<Record<string, number>>>(
    "/meta/counts",
  );
  return res.data;
}
