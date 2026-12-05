import type { ListingCategory } from "./types";
import { getListings } from "./listings";
import { safeFetch } from "./safeFetch";
import { filtersToListParams, type ListingsFilters } from "./searchParams";

/**
 * Loads a listing page's results with the "Near me" default.
 *
 * When the URL named no location, `filters.scope` defaults to `local` (the
 * visitor's country). If that country has nothing to show on this page, the
 * page falls back to all locations instead of an empty list, and
 * `localFallback` tells the UI to say so. An explicit "Near me" choice
 * (`?scope=local`) is respected even when empty.
 */
export async function loadListingsWithLocalDefault(
  filters: ListingsFilters,
  category: ListingCategory | "all",
  viewerCountry: string,
  label: string,
  limit = 200,
) {
  const fetchFor = (f: ListingsFilters) =>
    safeFetch(
      () => getListings(filtersToListParams(f, category, { limit, viewerCountry })),
      label,
    );

  const result = await fetchFor(filters);
  if (
    filters.scopeDefaulted &&
    result.ok &&
    result.data.meta.total === 0
  ) {
    const allFilters: ListingsFilters = { ...filters, scope: "all" };
    delete allFilters.scopeDefaulted;
    const fallback = await fetchFor(allFilters);
    if (fallback.ok && fallback.data.meta.total > 0) {
      return { result: fallback, filters: allFilters, localFallback: true };
    }
  }
  return { result, filters, localFallback: false };
}
