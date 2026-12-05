"use client";

import {
  CheckCircle2,
  History,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ExtracurricularCard } from "@/components/ExtracurricularCard";
import {
  countActiveFilters,
  emptyListingsFilters,
  filtersToQuery,
  type ListingsFilters,
} from "@/lib/api/searchParams";
import { countryFlag, countryName } from "@/lib/countries";
import type {
  CostOption,
  ExtracurricularType,
  Listing,
  ListingCategory,
} from "@/lib/api/types";
import {
  defaultListingFilterOptions,
  listingCategoryOptions,
  sortOptions,
  typesByCategory,
  type ListingFilterOptions,
  type ListingsSort,
} from "@/lib/data";

type Props = {
  items: Listing[];
  total: number;
  initialFilters: ListingsFilters;
  hrefBase: string;
  /** Which catalog section this explorer is rendering. */
  category?: ListingCategory | "all";
  filterOptions?: ListingFilterOptions;
  /** Visitor's ISO-2 country: labels "Near me" and drives card chips. */
  viewerCountry: string;
  loadFailed?: boolean;
  /**
   * The visitor's country had nothing here, so the page fell back from the
   * default "Near me" view to all locations; show a short note.
   */
  localFallback?: boolean;
};

type ActiveFilter = {
  key: string;
  label: string;
  onClear: () => void;
};

const liveTypeOptions = new Set([
  "Olympiad",
  "LocalFairs",
  "TechContest",
  "Conference",
  "MUN",
]);

export function ExtracurricularsExplorer({
  items,
  total,
  initialFilters,
  hrefBase,
  category = "all",
  filterOptions = defaultListingFilterOptions,
  viewerCountry,
  loadFailed = false,
  localFallback = false,
}: Props) {
  const router = useRouter();

  const [filters, setFilters] = useState<ListingsFilters>(initialFilters);
  useEffect(() => {
    setFilters(initialFilters);
    setQueryDraft(initialFilters.q);
  }, [initialFilters]);
  const [queryDraft, setQueryDraft] = useState(initialFilters.q);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const pushFilters = (next: ListingsFilters) => {
    setFilters(next);
    const qs = new URLSearchParams(filtersToQuery(next)).toString();
    const url = qs ? `${hrefBase}?${qs}` : hrefBase;
    startTransition(() => {
      router.replace(url, { scroll: false });
    });
  };

  // Switching section changes routes; types are category-specific, so they are
  // dropped while search, location, cost, grade, sort, and past are carried over.
  const onPickCategory = (value: string) => {
    const target = listingCategoryOptions.find((option) => option.value === value);
    if (!target || target.value === category) return;
    const qs = new URLSearchParams(
      filtersToQuery({ ...filters, type: [] }),
    ).toString();
    const url = qs ? `${target.href}?${qs}` : target.href;
    startTransition(() => {
      router.push(url, { scroll: false });
    });
  };

  // Debounce search input -> URL.
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (queryDraft === filters.q) return;
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      pushFilters({ ...filters, q: queryDraft });
    }, 250);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryDraft]);

  const activeFilterCount = countActiveFilters(filters);
  const locationValue = locationValueOf(filters);
  const countryOptions = locationCountryOptions(
    filterOptions.countries,
    filters.country,
  );
  // Types are category-specific, so the Type filter follows the section the
  // visitor is browsing. The catch-all catalog keeps the curated "live" subset
  // to avoid a wall of chips.
  const typeOptions: readonly string[] =
    category === "all"
      ? filterOptions.extracurricularTypes.filter(
          (t) => t !== "All" && liveTypeOptions.has(t),
        )
      : typesByCategory[category];
  const costOptionList = includeStringOption(
    filterOptions.costOptions,
    filters.cost[0] ?? "Any cost",
    "Any cost",
  );
  const gradeOptionList = includeStringOption(
    filterOptions.gradeOptions,
    filters.grade[0] ?? "All",
    "All",
  );
  const sortOptionList = filterOptions.sortOptions.length
    ? filterOptions.sortOptions
    : sortOptions;

  const clearAll = () => {
    const cleared = emptyListingsFilters(filters.sort);
    setQueryDraft("");
    pushFilters(cleared);
  };

  const activeFilters: ActiveFilter[] = [];
  if (filters.type.length) {
    activeFilters.push({
      key: "type",
      label: `Type: ${filters.type.join(", ")}`,
      onClear: () => pushFilters({ ...filters, type: [] }),
    });
  }
  if (filters.cost.length) {
    activeFilters.push({
      key: "cost",
      label: `Cost: ${filters.cost.join(", ")}`,
      onClear: () => pushFilters({ ...filters, cost: [] }),
    });
  }
  if (filters.grade.length) {
    activeFilters.push({
      key: "grade",
      label: `Grade ${filters.grade.join(", ")}`,
      onClear: () => pushFilters({ ...filters, grade: [] }),
    });
  }
  const locationLabel = locationFilterLabel(filters, viewerCountry);
  if (locationLabel) {
    activeFilters.push({
      key: "location",
      label: locationLabel,
      onClear: () => pushFilters(applyLocation(filters, LOCATION_ALL)),
    });
  }
  if (filters.q.trim()) {
    activeFilters.push({
      key: "q",
      label: `Search: ${filters.q}`,
      onClear: () => {
        setQueryDraft("");
        pushFilters({ ...filters, q: "" });
      },
    });
  }

  return (
    <div className="space-y-7">
      <section className="overflow-hidden rounded-3xl bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-[#0B4650]/10 p-3 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 rounded-full bg-[#E0F2F1] px-3 py-1 text-xs font-bold text-[#0B4650]">
              <Sparkles className="h-3.5 w-3.5 text-[#F28F6B]" aria-hidden />
              Catalog controls
            </p>
            <p className="mt-1.5 text-xs font-semibold leading-relaxed text-[#0B4650]/65">
              Search, sort, and narrow the board without losing your place.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#0B4650]/70">
            <span className="rounded-full bg-[#0B4650] px-3 py-1.5 font-bold text-white">
              {total} {total === 1 ? "result" : "results"}
            </span>
            {activeFilterCount > 0 ? (
              <span className="rounded-full bg-[#F28F6B]/18 px-3 py-1.5 text-[#8C3F24]">
                {activeFilterCount} active{" "}
                {activeFilterCount === 1 ? "filter" : "filters"}
              </span>
            ) : filters.scope === "local" ? (
              // "Near me" is the default view, so it isn't counted as a
              // filter, but the header mustn't claim "Showing everything".
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#A3E4D7]/28 px-3 py-1.5 text-[#0B4650]">
                <span aria-hidden className="leading-none">
                  {countryFlag(viewerCountry)}
                </span>
                Events in {countryName(viewerCountry)}
              </span>
            ) : !filters.past ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#A3E4D7]/28 px-3 py-1.5 text-[#0B4650]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                Showing everything
              </span>
            ) : null}
            {isPending ? (
              <span className="rounded-full bg-white px-3 py-1.5 text-[#0B4650]/45 ring-1 ring-[#0B4650]/8">
                Updating…
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => pushFilters({ ...filters, past: !filters.past })}
              aria-pressed={filters.past}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-[#0B4650]/20 ${
                filters.past
                  ? "bg-[#F28F6B] text-[#0B4650]"
                  : "bg-[#0B4650]/6 text-[#0B4650] hover:bg-[#0B4650]/10"
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden />
              Past events
            </button>
          </div>
        </div>

        <div className="p-3 sm:p-4">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <label className="relative flex-1">
              <span className="sr-only">Search extracurriculars</span>
              <Search
                className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#0B4650]/42"
                aria-hidden
              />
              <input
                type="search"
                value={queryDraft}
                onChange={(e) => setQueryDraft(e.target.value)}
                placeholder="Search title, organization, tag, or location…"
                className="min-h-10 w-full rounded-xl border border-[#0B4650]/12 bg-[#F9F8F6]/80 py-2 pl-10 pr-3 text-sm font-semibold text-[#0B4650] placeholder:text-[#0B4650]/50 outline-none transition-colors focus:border-[#0B4650]/35 focus:bg-white"
              />
            </label>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <SelectControl
                label="Category"
                value={category}
                onChange={onPickCategory}
              >
                {listingCategoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </SelectControl>

              <SelectControl
                label="Location"
                value={locationValue}
                onChange={(value) => pushFilters(applyLocation(filters, value))}
              >
                <LocationOptions
                  viewerCountry={viewerCountry}
                  countries={countryOptions}
                />
              </SelectControl>

              <SelectControl
                label="Sort"
                value={filters.sort}
                onChange={(value) =>
                  pushFilters({
                    ...filters,
                    sort: value as ListingsSort,
                  })
                }
              >
                {sortOptionList.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </SelectControl>

              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                className="col-span-2 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#0B4650]/12 bg-white/80 px-3 py-2 text-sm font-bold text-[#0B4650] transition-colors hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B4650]/20 sm:col-span-1"
                aria-expanded={filtersOpen}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden />
                {filtersOpen ? "Hide filters" : "Show filters"}
                {activeFilterCount > 0 ? (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F28F6B] px-1.5 text-[11px] font-bold text-white">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => setMobileOpen((v) => !v)}
                className="col-span-2 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#0B4650]/12 bg-white/80 px-3 py-2 text-sm font-bold text-[#0B4650] transition-colors hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B4650]/20 sm:col-span-1 lg:hidden"
                aria-expanded={mobileOpen}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden />
                Filters
                {activeFilterCount > 0 ? (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F28F6B] px-1.5 text-[11px] font-bold text-white">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>
            </div>
          </div>

          <div
            className={`${mobileOpen || filtersOpen ? "mt-3 flex" : "mt-3 hidden"} flex-col gap-3 border-t border-[#0B4650]/10 pt-3`}
          >
            <FilterRow label="Type">
              <FilterChip
                active={filters.type.length === 0}
                onClick={() => pushFilters({ ...filters, type: [] })}
              >
                All
              </FilterChip>
              {typeOptions.map((t) => (
                <FilterChip
                  key={t}
                  active={filters.type.includes(t as ExtracurricularType)}
                  onClick={() => {
                    const next = filters.type.includes(t as ExtracurricularType)
                      ? filters.type.filter((x) => x !== t)
                      : [...filters.type, t as ExtracurricularType];
                    pushFilters({ ...filters, type: next });
                  }}
                >
                  {t}
                </FilterChip>
              ))}
            </FilterRow>

            <FilterRow label="Cost">
              {costOptionList.map((c) => (
                <FilterChip
                  key={c}
                  active={filters.cost.includes(c as CostOption)}
                  onClick={() => {
                    const next = filters.cost.includes(c as CostOption)
                      ? filters.cost.filter((x) => x !== c)
                      : [...filters.cost, c as CostOption];
                    pushFilters({ ...filters, cost: next });
                  }}
                >
                  {c}
                </FilterChip>
              ))}
            </FilterRow>

            <FilterRow label="Grade">
              <FilterChip
                active={filters.grade.length === 0}
                onClick={() => pushFilters({ ...filters, grade: [] })}
              >
                All
              </FilterChip>
              {gradeOptionList.map((g) => (
                <FilterChip
                  key={g}
                  active={filters.grade.includes(g)}
                  onClick={() => {
                    const next = filters.grade.includes(g)
                      ? filters.grade.filter((x) => x !== g)
                      : [...filters.grade, g];
                    pushFilters({ ...filters, grade: next });
                  }}
                >
                  {g}
                </FilterChip>
              ))}
            </FilterRow>
          </div>

          {activeFilters.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#0B4650]/10 pt-3">
              <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-[#0B4650]/45">
                Active
              </span>
              {activeFilters.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  onClick={filter.onClear}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0B4650]/6 px-3 py-1 text-xs font-bold text-[#0B4650] transition-colors hover:bg-[#0B4650]/10 focus:outline-none focus:ring-2 focus:ring-[#0B4650]/20"
                >
                  {filter.label}
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              ))}
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0B4650]/15 bg-white/70 px-3 py-1 text-xs font-bold text-[#0B4650]
 transition-colors hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B4650]/20"
              >
                Clear all
              </button>
            </div>
          ) : null}
        </div>
      </section>

      {localFallback ? (
        <p
          role="status"
          className="flex items-start gap-2.5 rounded-2xl bg-[#FFE4C4]/55 px-4 py-3 text-sm font-semibold text-[#8A4B2C] ring-1 ring-[#F28F6B]/25"
        >
          <span aria-hidden className="text-base leading-none">
            {countryFlag(viewerCountry)}
          </span>
          <span>
            No events in {countryName(viewerCountry)} here yet, so you&rsquo;re
            seeing all locations.
          </span>
        </p>
      ) : null}

      {loadFailed ? (
        <div className="rounded-3xl border border-white/85 bg-white/74 p-10 text-center backdrop-blur-xl sm:p-12">
          <h3 className="font-display mb-2 text-xl font-bold text-[#0B4650]">
            Couldn&rsquo;t load programs right now
          </h3>
          <p className="mx-auto max-w-sm text-sm font-semibold leading-relaxed text-[#0B4650]/70">
            The catalog service is temporarily unavailable. Please refresh or
            try again in a moment.
          </p>
        </div>
      ) : items.length === 0 ? (
        filters.past ? (
          <div className="rounded-3xl border border-white/85 bg-white/74 p-10 text-center backdrop-blur-xl sm:p-12">
            <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#F28F6B]/18 text-[#8C3F24]">
              <History className="h-6 w-6" aria-hidden />
            </span>
            <h3 className="font-display mb-2 text-xl font-bold text-[#0B4650]">
              No past events yet
            </h3>
            <p className="mx-auto max-w-sm text-sm font-semibold leading-relaxed text-[#0B4650]/75">
              Events added from the admin will appear here once their deadline
              has passed.
            </p>
            <button
              type="button"
              onClick={() => pushFilters({ ...filters, past: false })}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#0B4650] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#062E35] focus:outline-none focus:ring-2 focus:ring-[#0B4650]/30"
            >
              Back to upcoming
            </button>
          </div>
        ) : (
          <div className="rounded-3xl border border-white/85 bg-white/74 p-10 text-center backdrop-blur-xl sm:p-12">
            <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#A3E4D7]/30 text-[#0B4650]">
              <Search className="h-6 w-6" aria-hidden />
            </span>
            <h3 className="font-display mb-2 text-xl font-bold text-[#0B4650]">
              No matches just yet
            </h3>
            <p className="mx-auto max-w-sm text-sm font-semibold leading-relaxed text-[#0B4650]/75">
              Try broadening your grade, location, or cost filters — or clear them
              all to see the full list.
            </p>
            <button
              type="button"
              onClick={clearAll}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#0B4650] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#062E35] focus:outline-none focus:ring-2 focus:ring-[#0B4650]/30"
            >
              Reset filters
            </button>
          </div>
        )
      ) : (
        <>
          <h2 className="sr-only">Programs</h2>
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item) => (
              <div key={item.id} id={item.id} className="h-full min-w-0 scroll-mt-36">
                <ExtracurricularCard item={item} viewerCountry={viewerCountry} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ── Location filter ─────────────────────────────────────────────────────
 * One select drives two URL params: `scope` (Near me / International) and
 * `country` (a specific ISO-2 code). Option values encode which one is set.
 */

export const LOCATION_ALL = "all";
export const LOCATION_LOCAL = "scope:local";
export const LOCATION_INTERNATIONAL = "scope:international";
const COUNTRY_PREFIX = "country:";

/** Select value for the current filters. */
export function locationValueOf(filters: ListingsFilters): string {
  if (filters.country) return `${COUNTRY_PREFIX}${filters.country}`;
  if (filters.scope === "local") return LOCATION_LOCAL;
  if (filters.scope === "international") return LOCATION_INTERNATIONAL;
  return LOCATION_ALL;
}

/**
 * Applies a location select value. Picking any location also drops the
 * legacy `region` param so old links cannot combine with the new filter.
 */
export function applyLocation(
  filters: ListingsFilters,
  value: string,
): ListingsFilters {
  const base: ListingsFilters = {
    ...filters,
    region: "All regions",
    scope: "all",
    country: undefined,
  };
  if (value === LOCATION_LOCAL) return { ...base, scope: "local" };
  if (value === LOCATION_INTERNATIONAL) {
    return { ...base, scope: "international" };
  }
  if (value.startsWith(COUNTRY_PREFIX)) {
    return { ...base, country: value.slice(COUNTRY_PREFIX.length) };
  }
  return base;
}

/** "<flag> <name>" for a country code. */
export function countryLabel(code: string): string {
  return `${countryFlag(code)} ${countryName(code)}`.trim();
}

/** Short label for the active-filter chip, or null when nothing is set. */
export function locationFilterLabel(
  filters: ListingsFilters,
  viewerCountry: string,
): string | null {
  if (filters.country) return countryLabel(filters.country);
  if (filters.scope === "local") return `Near me · ${countryLabel(viewerCountry)}`;
  if (filters.scope === "international") return "International";
  // Legacy `?region=` links still filter; show them so they can be cleared.
  if (filters.region && filters.region !== "All regions") return filters.region;
  return null;
}

/** Countries for the select, keeping a URL-selected one that has no listings. */
export function locationCountryOptions(
  countries: readonly string[] | undefined,
  selected: string | undefined,
): readonly string[] {
  const list = countries ?? [];
  if (!selected || list.includes(selected)) return list;
  return [...list, selected];
}

/** `<option>`s for the location select (shared with ListingGrid). */
export function LocationOptions({
  viewerCountry,
  countries,
}: {
  viewerCountry: string;
  countries: readonly string[];
}) {
  return (
    <>
      <option value={LOCATION_ALL}>All locations</option>
      <option value={LOCATION_LOCAL}>
        Near me ({countryLabel(viewerCountry)})
      </option>
      <option value={LOCATION_INTERNATIONAL}>International</option>
      {countries.length > 0 ? (
        <>
          <option disabled value="__divider">
            ──────────
          </option>
          {countries.map((code) => (
            <option key={code} value={`${COUNTRY_PREFIX}${code}`}>
              {countryLabel(code)}
            </option>
          ))}
        </>
      ) : null}
    </>
  );
}

function includeStringOption(
  options: readonly string[],
  value: string,
  sentinel: string,
): readonly string[] {
  if (value === sentinel || options.includes(value)) return options;
  return [...options, value];
}

function SelectControl({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-10 w-full rounded-xl border border-[#0B4650]/12 bg-white/80 px-3 py-2 text-sm font-bold text-[#0B4650] outline-none transition-colors focus:border-[#0B4650]/35 focus:bg-white sm:min-w-32"
      >
        {children}
      </select>
    </label>
  );
}

function FilterRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
      <span className="w-16 shrink-0 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0B4650]/50">
        {label}
      </span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1 text-xs font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-[#0B4650]/20 ${
        active
          ? "bg-[#0B4650] text-white"
          : "bg-white/75 text-[#0B4650]/72 hover:bg-white hover:text-[#0B4650]"
      }`}
    >
      {children}
    </button>
  );
}
