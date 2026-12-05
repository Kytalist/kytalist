import { normalizeCountryCode } from "../countries";
import type {
  CostOption,
  ExtracurricularType,
  ListingCategory,
  ListingScope,
  ListingsListParams,
  ListingsSort,
} from "./types";

const TYPE_VALUES = new Set<ExtracurricularType>([
  "Olympiad",
  "Quiz",
  "LocalFairs",
  "Research",
  "WritingCompetition",
  "Debate",
  "Internship",
  "Mentorship",
  "TechContest",
  "Hackathon",
  "Startup",
  "FilmArt",
  "ExchangeProgram",
  "Conference",
  "MUN",
]);

const COST_VALUES = new Set<CostOption>(["Free", "Paid", "Stipend"]);

const SORT_VALUES = new Set<ListingsSort>(["deadline", "alpha", "recent"]);

const SCOPE_VALUES = new Set<ListingScope>(["all", "local", "international"]);

export type RawSearchParams = Record<string, string | string[] | undefined>;

export type ListingsFilters = {
  type: ExtracurricularType[];
  cost: CostOption[];
  grade: string[];
  /** Legacy region filter (still parsed from old links). */
  region: string;
  /**
   * URL `scope`: `all` | `local` | `international`. With no location in the
   * URL (no scope, country or region) the default is `local`: the
   * visitor's own country, as chosen in the header.
   */
  scope: ListingScope;
  /** True when `scope` is `local` only because the URL named no location. */
  scopeDefaulted?: boolean;
  /** URL `country`: explicit ISO-2 filter (uppercase), or undefined. */
  country?: string | undefined;
  q: string;
  sort: ListingsSort;
  past: boolean;
};

/** Filters with nothing selected (default sort unless given). */
export function emptyListingsFilters(
  sort: ListingsSort = "deadline",
): ListingsFilters {
  return {
    type: [],
    cost: [],
    grade: [],
    region: "All regions",
    scope: "all",
    country: undefined,
    q: "",
    sort,
    past: false,
  };
}

function pickString(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

function splitValues(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) return value.flatMap((v) => String(v).split(","));
  if (typeof value === "string") return value.split(",");
  return [];
}

/**
 * Parse a Next.js searchParams object into well-typed listing filters.
 */
export function parseListingsFilters(raw: RawSearchParams): ListingsFilters {
  const type = splitValues(raw["type"])
    .map((v) => v.trim())
    .filter((v) => TYPE_VALUES.has(v as ExtracurricularType))
    .map((v) => v as ExtracurricularType);

  const cost = splitValues(raw["cost"])
    .map((v) => v.trim())
    .filter((v) => COST_VALUES.has(v as CostOption))
    .map((v) => v as CostOption);

  const grade = splitValues(raw["grade"])
    .map((v) => v.trim())
    .filter((v) => v && v !== "All");

  const regionRaw = pickString(raw["region"])?.trim();
  const region =
    regionRaw && regionRaw !== "All regions" ? regionRaw : "All regions";

  const country = normalizeCountryCode(pickString(raw["country"])) ?? undefined;

  // No location in the URL → default to the visitor's country ("Near me").
  // "All locations" is the explicit `scope=all`; links that name a country
  // or a legacy region keep exactly that filter.
  const scopeRaw = pickString(raw["scope"])?.trim().toLowerCase();
  const explicitScope =
    scopeRaw && SCOPE_VALUES.has(scopeRaw as ListingScope)
      ? (scopeRaw as ListingScope)
      : undefined;
  const namesLocation = Boolean(country) || region !== "All regions";
  const scopeDefaulted = !explicitScope && !namesLocation;
  const scope: ListingScope = explicitScope ?? (scopeDefaulted ? "local" : "all");

  const q = pickString(raw["q"])?.trim() ?? "";

  const sortRaw = pickString(raw["sort"]);
  const sort =
    sortRaw && SORT_VALUES.has(sortRaw as ListingsSort)
      ? (sortRaw as ListingsSort)
      : "deadline";

  const past = pickString(raw["past"]) === "true";

  return {
    type,
    cost,
    grade,
    region,
    scope,
    ...(scopeDefaulted ? { scopeDefaulted: true } : {}),
    country,
    q,
    sort,
    past,
  };
}

export type FiltersToListParamsExtra = Pick<
  ListingsListParams,
  "limit" | "offset" | "viewerCountry"
>;

/**
 * Build the API call params from parsed filters + a fixed category.
 *
 * Pass the visitor's country as `extra.viewerCountry` (from
 * `getViewerCountry()`): it enables local-first ordering and `scope`.
 */
export function filtersToListParams(
  filters: ListingsFilters,
  category: ListingCategory | "all" = "all",
  extra: FiltersToListParamsExtra = {},
): ListingsListParams {
  const params: ListingsListParams = { category, sort: filters.sort };
  if (filters.type.length) params.type = filters.type.join(",");
  if (filters.cost.length) params.cost = filters.cost.join(",");
  if (filters.grade.length) params.grade = filters.grade.join(",");
  if (filters.region !== "All regions") params.region = filters.region;
  if (filters.scope && filters.scope !== "all") params.scope = filters.scope;
  if (filters.country) params.country = filters.country;
  if (filters.q) params.q = filters.q;
  if (filters.past) params.past = true;
  const viewerCountry = normalizeCountryCode(extra.viewerCountry);
  if (viewerCountry) params.viewerCountry = viewerCountry;
  if (extra.limit !== undefined) params.limit = extra.limit;
  if (extra.offset !== undefined) params.offset = extra.offset;
  return params;
}

/**
 * Serialize filters into a URLSearchParams-ready record.
 */
export function filtersToQuery(
  filters: ListingsFilters,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (filters.type.length) out["type"] = filters.type.join(",");
  if (filters.cost.length) out["cost"] = filters.cost.join(",");
  if (filters.grade.length) out["grade"] = filters.grade.join(",");
  if (filters.region !== "All regions") out["region"] = filters.region;
  // `local` is the default, so it needs no param. `all` must be written out,
  // or reloading the URL would fall back to the local default. With a
  // country/region in the URL, scope doesn't apply and is left out.
  const namesLocation = Boolean(filters.country) || filters.region !== "All regions";
  if (filters.scope === "international") out["scope"] = "international";
  else if (filters.scope === "all" && !namesLocation) out["scope"] = "all";
  if (filters.country) out["country"] = filters.country;
  if (filters.q) out["q"] = filters.q;
  if (filters.sort !== "deadline") out["sort"] = filters.sort;
  if (filters.past) out["past"] = "true";
  return out;
}

export function countActiveFilters(filters: ListingsFilters): number {
  let n = 0;
  if (filters.type.length) n++;
  if (filters.cost.length) n++;
  if (filters.grade.length) n++;
  if (filters.region !== "All regions") n++;
  // "Near me" is the default view, not a filter the visitor added.
  if (filters.scope === "international") n++;
  if (filters.country) n++;
  if (filters.q.trim()) n++;
  return n;
}