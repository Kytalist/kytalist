"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Loader2 } from "lucide-react";
import {
  COUNTRY_CODES,
  COUNTRY_CHOICE_COOKIE,
  COUNTRY_COOKIE,
  COUNTRY_COOKIE_MAX_AGE,
  countryFlag,
  countryName,
  normalizeCountryCode,
} from "@/lib/countries";

type CountryOption = { code: string; label: string; name: string };

let cachedOptions: CountryOption[] | null = null;

function getCountryOptions(): CountryOption[] {
  if (cachedOptions) return cachedOptions;
  cachedOptions = COUNTRY_CODES.map((code) => {
    const name = countryName(code);
    return { code, name, label: `${countryFlag(code)} ${name}`.trim() };
  }).sort((a, b) => a.name.localeCompare(b.name));
  return cachedOptions;
}

function writeCountryCookie(code: string): void {
  const secure =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; secure"
      : "";
  const attrs = `path=/; max-age=${COUNTRY_COOKIE_MAX_AGE}; samesite=lax${secure}`;
  document.cookie = `${COUNTRY_COOKIE}=${code}; ${attrs}`;
  // Mark it as the visitor's own choice so geo detection doesn't override it.
  document.cookie = `${COUNTRY_CHOICE_COOKIE}=1; ${attrs}`;
}

type Props = {
  /** Visitor's current ISO-2 country (from `getViewerCountry()`). */
  current: string;
  /**
   * `compact` (default): pill for the desktop header; the country name is
   * hidden on narrower desktop widths. `full`: full-width row for menus.
   */
  variant?: "compact" | "full";
  className?: string;
};

export function CountryPicker({
  current,
  variant = "compact",
  className = "",
}: Props) {
  const router = useRouter();
  const selectId = useId();
  const [isPending, startTransition] = useTransition();
  const normalizedCurrent = normalizeCountryCode(current) ?? current;
  const [value, setValue] = useState(normalizedCurrent);
  const [prevCurrent, setPrevCurrent] = useState(normalizedCurrent);

  // Follow server-side changes (e.g. after router.refresh()).
  if (prevCurrent !== normalizedCurrent) {
    setPrevCurrent(normalizedCurrent);
    setValue(normalizedCurrent);
  }

  const options = getCountryOptions();
  const flag = countryFlag(value);
  const name = countryName(value);

  const onChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const next = normalizeCountryCode(event.target.value);
    if (!next || next === value) return;
    setValue(next);
    writeCountryCookie(next);
    startTransition(() => {
      router.refresh();
    });
  };

  const select = (
    <select
      id={selectId}
      value={value}
      onChange={onChange}
      aria-busy={isPending || undefined}
      className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
    >
      {options.map((option) => (
        <option key={option.code} value={option.code}>
          {option.label}
        </option>
      ))}
    </select>
  );

  if (variant === "full") {
    return (
      <div
        className={`relative flex items-center justify-between gap-3 rounded-2xl bg-[#F9F8F6] px-3 py-3 ring-1 ring-[#0B4650]/8 focus-within:ring-2 focus-within:ring-[#0B4650]/25 ${className}`}
      >
        <label
          htmlFor={selectId}
          className="text-xs font-bold uppercase tracking-wide text-[#0B4650]/58"
        >
          Show events for
        </label>
        <span className="pointer-events-none flex min-w-0 items-center gap-2 text-sm font-extrabold text-[#0B4650]">
          <span aria-hidden className="text-base leading-none">
            {flag}
          </span>
          <span className="truncate">{name}</span>
          {isPending ? (
            <Loader2
              className="h-4 w-4 shrink-0 animate-spin text-[#0B4650]/50"
              aria-hidden
            />
          ) : (
            <ChevronDown
              className="h-4 w-4 shrink-0 text-[#0B4650]/48"
              strokeWidth={2.5}
              aria-hidden
            />
          )}
        </span>
        {select}
      </div>
    );
  }

  return (
    <div
      title={`Showing events for ${name}`}
      className={`relative inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-2 text-sm font-bold text-[#0B4650] ring-1 ring-[#0B4650]/8 transition-colors hover:bg-white focus-within:ring-2 focus-within:ring-[#0B4650]/25 ${className}`}
    >
      <label htmlFor={selectId} className="sr-only">
        Show events for
      </label>
      <span aria-hidden className="pointer-events-none text-base leading-none">
        {flag}
      </span>
      <span className="pointer-events-none hidden max-w-32 truncate xl:inline">
        {name}
      </span>
      <span className="pointer-events-none xl:hidden">{value}</span>
      {isPending ? (
        <Loader2
          className="pointer-events-none h-3.5 w-3.5 animate-spin text-[#0B4650]/50"
          aria-hidden
        />
      ) : (
        <ChevronDown
          className="pointer-events-none h-3.5 w-3.5 text-[#0B4650]/45"
          strokeWidth={2.5}
          aria-hidden
        />
      )}
      {select}
    </div>
  );
}
