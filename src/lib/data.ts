/**
 * Static catalog metadata used as fallbacks when the API is unreachable.
 *
 * Live values now come from `GET /api/v1/meta` via `src/lib/api/meta.ts`;
 * components should prefer those when available.
 *
 * Listing types are re-exported from `src/lib/api/types.ts` so existing
 * imports of `Listing`, `ExtracurricularType`, `CostOption` keep working.
 */

import type {
  ExtracurricularType,
  Listing,
  ListingCategory,
  Meta,
  SortOption,
} from "@/lib/api/types";
import { countryName, normalizeCountryCode } from "@/lib/countries";

export type {
  CostOption,
  ExtracurricularType,
  Listing,
  ListingCategory,
  ListingsSort,
  Meta,
  SortOption,
} from "@/lib/api/types";

export const extracurricularTypes = [
  "All",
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
] as const;

export const costOptions = ["Any cost", "Free", "Paid", "Stipend"] as const;

export const gradeOptions = [
  "Primary",
  "High School",
  "College",
  "O Level",
  "A Level",
  "Undergraduate",
  "Postgraduate",
  "Professional",
] as const;

export const sortOptions = [
  { value: "deadline", label: "Earliest first" },
  { value: "alpha", label: "A → Z" },
  { value: "recent", label: "Recently added" },
] as const;

/** Catalog sections the explorer can switch between. */
export const listingCategoryOptions = [
  { value: "all", label: "All categories", href: "/activities" },
  { value: "academic", label: "Academic", href: "/academic" },
  { value: "professional", label: "Professional", href: "/professional" },
  { value: "competition", label: "Competition", href: "/competition" },
  { value: "opportunity", label: "Opportunities", href: "/opportunities" },
] as const;

/** Types that belong to each category, used to scope the Type filter. */
export const typesByCategory: Record<
  ListingCategory,
  readonly ExtracurricularType[]
> = {
  academic: [
    "Olympiad",
    "Quiz",
    "LocalFairs",
    "Research",
    "WritingCompetition",
    "Debate",
  ],
  professional: ["Internship", "Mentorship"],
  competition: ["TechContest", "Hackathon", "Startup", "FilmArt"],
  opportunity: ["ExchangeProgram", "Conference", "MUN"],
};

export const regions = [
  "All regions",
  "Bangladesh",
  "International",
] as const;

export type ListingFilterOptions = {
  /** Legacy region options (kept for old `?region=` links). */
  regions: readonly string[];
  /** ISO-2 codes (uppercase) that have listings, sorted by display name. */
  countries: readonly string[];
  extracurricularTypes: readonly string[];
  costOptions: readonly string[];
  gradeOptions: readonly string[];
  sortOptions: readonly SortOption[];
};

export const defaultListingFilterOptions: ListingFilterOptions = {
  regions,
  countries: [],
  extracurricularTypes,
  costOptions,
  gradeOptions,
  sortOptions,
};

function mergeCountryOptions(
  ...groups: Array<readonly (string | null | undefined)[] | null | undefined>
): string[] {
  const seen = new Set<string>();
  for (const group of groups) {
    for (const value of group ?? []) {
      const code = normalizeCountryCode(value);
      if (code) seen.add(code);
    }
  }
  return [...seen].sort((a, b) => countryName(a).localeCompare(countryName(b)));
}

function mergeStringOptions(
  sentinel: string,
  ...groups: Array<readonly (string | null | undefined)[] | null | undefined>
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  const add = (value: string | null | undefined) => {
    const trimmed = value?.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(trimmed);
  };

  add(sentinel);
  for (const group of groups) {
    for (const value of group ?? []) add(value);
  }

  return out;
}

function mergeSortOptions(
  ...groups: Array<readonly SortOption[] | null | undefined>
): SortOption[] {
  const seen = new Set<string>();
  const out: SortOption[] = [];

  for (const group of groups) {
    for (const option of group ?? []) {
      if (!option.value || !option.label || seen.has(option.value)) continue;
      seen.add(option.value);
      out.push(option);
    }
  }

  return out;
}

export function mergeListingFilterOptions(
  meta: Meta | null | undefined,
  items: readonly Listing[] = [],
): ListingFilterOptions {
  return {
    regions: mergeStringOptions(
      "All regions",
      regions,
      meta?.regions,
      items.map((item) => item.region),
    ),
    countries: mergeCountryOptions(
      meta?.countries,
      items.map((item) => item.country),
    ),
    extracurricularTypes: mergeStringOptions(
      "All",
      extracurricularTypes,
      meta?.extracurricularTypes,
      items.flatMap((item) => item.types ?? []),
    ),
    costOptions: mergeStringOptions(
      "Any cost",
      costOptions,
      meta?.costOptions,
      items.map((item) => item.cost),
    ),
    gradeOptions: mergeStringOptions(
      "",
      gradeOptions,
      meta?.gradeOptions,
      items.flatMap((item) => item.grades ?? []),
    ),
    sortOptions: mergeSortOptions(sortOptions, meta?.sortOptions),
  };
}
