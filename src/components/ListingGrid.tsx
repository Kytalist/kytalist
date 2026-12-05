"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  LOCATION_ALL,
  LOCATION_INTERNATIONAL,
  LOCATION_LOCAL,
  applyLocation,
  countryLabel,
  locationCountryOptions,
  locationValueOf,
} from "@/components/ExtracurricularsExplorer";
import { OpportunityCard } from "@/components/OpportunityCard";
import {
  filtersToQuery,
  type ListingsFilters,
} from "@/lib/api/searchParams";
import { countryFlag, countryName } from "@/lib/countries";
import type { Listing } from "@/lib/api/types";
import {
  defaultListingFilterOptions,
  type ListingFilterOptions,
} from "@/lib/data";

type Props = {
  items: Listing[];
  hrefBase: string;
  initialFilters: ListingsFilters;
  /** Visitor's ISO-2 country, used for the "Near me" chip. */
  viewerCountry: string;
  filterOptions?: ListingFilterOptions;
  /** Show the location chips (All / Near me / International / countries). */
  showRegionFilter?: boolean;
  loadFailed?: boolean;
  /**
   * The visitor's country had nothing here, so the page fell back from the
   * default "Near me" view to all locations; show a short note.
   */
  localFallback?: boolean;
};

export function ListingGrid({
  items,
  hrefBase,
  initialFilters,
  viewerCountry,
  filterOptions = defaultListingFilterOptions,
  showRegionFilter = true,
  loadFailed = false,
  localFallback = false,
}: Props) {
  const router = useRouter();
  const [location, setLocation] = useState<string>(() =>
    locationValueOf(initialFilters),
  );
  const [isPending, startTransition] = useTransition();

  const onPickLocation = (value: string) => {
    setLocation(value);
    const qs = new URLSearchParams(
      filtersToQuery(applyLocation(initialFilters, value)),
    ).toString();
    const url = qs ? `${hrefBase}?${qs}` : hrefBase;
    startTransition(() => {
      router.replace(url, { scroll: false });
    });
  };

  const countries = locationCountryOptions(
    filterOptions.countries,
    initialFilters.country,
  );
  const locationOptions: { value: string; label: string }[] = [
    { value: LOCATION_ALL, label: "All locations" },
    { value: LOCATION_LOCAL, label: `Near me · ${countryLabel(viewerCountry)}` },
    { value: LOCATION_INTERNATIONAL, label: "International" },
    ...countries.map((code) => ({
      value: locationValueOf({ ...initialFilters, country: code }),
      label: countryLabel(code),
    })),
  ];

  // An old `?region=` link still filters results; show it as its own
  // pressed chip (with a clear action) instead of highlighting "All locations".
  const legacyRegion =
    location === LOCATION_ALL &&
    initialFilters.region &&
    initialFilters.region !== "All regions"
      ? initialFilters.region
      : null;

  return (
    <div className="space-y-8">
      {showRegionFilter ? (
        <div
          role="group"
          aria-label="Filter by location"
          className="flex flex-wrap items-center gap-2"
        >
          {locationOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={!legacyRegion && location === option.value}
              onClick={() => onPickLocation(option.value)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition-all ${
                !legacyRegion && location === option.value
                  ? "bg-[#0B4650] text-white shadow-sm"
                  : "bg-white/70 text-[#0B4650]/70 hover:bg-white hover:text-[#0B4650]"
              } `}
            >
              {option.label}
            </button>
          ))}
          {legacyRegion ? (
            <button
              type="button"
              aria-pressed
              onClick={() => onPickLocation(LOCATION_ALL)}
              aria-label={`Clear region filter ${legacyRegion}`}
              className="rounded-full bg-[#0B4650] px-4 py-2 text-sm font-semibold text-white shadow-sm"
            >
              Region: {legacyRegion} ✕
            </button>
          ) : null}
          {isPending ? (
            <span className="ml-1 text-xs font-medium text-[#0B4650]/40">
              Updating…
            </span>
          ) : null}
        </div>
      ) : null}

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
        <p className="text-center text-[#0B4650]/60">
          Couldn&rsquo;t load programs right now. Please refresh or try again
          shortly.
        </p>
      ) : items.length === 0 ? (
        <p className="text-center text-[#0B4650]/60">
          No listings in this location yet. Try &ldquo;All locations&rdquo; or
          another country.
        </p>
      ) : (
        <div className="grid gap-8 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <div key={item.id} id={item.id} className="scroll-mt-36">
              <OpportunityCard item={item} hrefBase={hrefBase} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
