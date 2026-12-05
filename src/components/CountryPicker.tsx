"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
  type KeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Globe2, Loader2, Search } from "lucide-react";
import {
  COUNTRY_CODES,
  COUNTRY_CHOICE_COOKIE,
  COUNTRY_COOKIE,
  COUNTRY_COOKIE_MAX_AGE,
  countryFlag,
  countryName,
  normalizeCountryCode,
} from "@/lib/countries";

type CountryOption = { code: string; name: string; flag: string; key: string };

let cachedOptions: CountryOption[] | null = null;

/** Lower-case, accent-free text for matching ("türkiye" → "turkiye"). */
function searchKey(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function getCountryOptions(): CountryOption[] {
  if (cachedOptions) return cachedOptions;
  cachedOptions = COUNTRY_CODES.map((code) => {
    const name = countryName(code);
    return { code, name, flag: countryFlag(code), key: searchKey(`${name} ${code}`) };
  }).sort((a, b) => a.name.localeCompare(b.name));
  return cachedOptions;
}

/** Common alternative names, so searching "turkey" or "uk" still finds them. */
const ALIASES: Record<string, string[]> = {
  TR: ["turkey"],
  GB: ["uk", "britain", "england"],
  US: ["usa", "america"],
  AE: ["uae", "emirates"],
  KR: ["korea"],
  NL: ["holland"],
};

/**
 * Match rank for a search (lower is better), or null for no match:
 * 0 name/code starts with it ("nether" → Netherlands), 1 an alias does
 * ("turkey" → Türkiye), 2 a later word does ("kingdom" → United Kingdom),
 * 3 it appears anywhere ("nether" → Caribbean Netherlands).
 */
function matchRank(option: CountryOption, query: string): number | null {
  const name = searchKey(option.name);
  if (name.startsWith(query) || option.code.toLowerCase() === query) return 0;
  if ((ALIASES[option.code] ?? []).some((alias) => alias.startsWith(query))) return 1;
  if (name.split(/[\s,()-]+/).some((word) => word.startsWith(query))) return 2;
  if (option.key.includes(query)) return 3;
  return null;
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
   * `compact` (default): pill for the desktop header, list opens as a
   * floating panel. `full`: full-width row for the mobile menu, list opens
   * inline below it (nothing gets clipped by the menu).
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
  const baseId = useId();
  const listId = `${baseId}-list`;
  const [isPending, startTransition] = useTransition();
  const normalizedCurrent = normalizeCountryCode(current) ?? current;
  const [value, setValue] = useState(normalizedCurrent);
  const [prevCurrent, setPrevCurrent] = useState(normalizedCurrent);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Follow server-side changes (e.g. after router.refresh()).
  if (prevCurrent !== normalizedCurrent) {
    setPrevCurrent(normalizedCurrent);
    setValue(normalizedCurrent);
  }

  const flag = countryFlag(value);
  const name = countryName(value);

  // No search: current country first, then A–Z. Searching: best matches
  // first (see matchRank), A–Z within the same rank, so Enter picks the
  // most likely country.
  const visible = useMemo(() => {
    const options = getCountryOptions();
    const q = searchKey(query.trim());
    if (!q) {
      const currentOption = options.find((o) => o.code === value);
      return currentOption
        ? [currentOption, ...options.filter((o) => o.code !== value)]
        : options;
    }
    return options
      .map((option) => ({ option, rank: matchRank(option, q) }))
      .filter((r): r is { option: CountryOption; rank: number } => r.rank !== null)
      .sort((a, b) => a.rank - b.rank)
      .map((r) => r.option);
  }, [query, value]);

  const openList = () => {
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
  };

  const closeList = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };

  const choose = (code: string) => {
    closeList(true);
    if (code === value) return;
    setValue(code);
    writeCountryCookie(code);
    startTransition(() => {
      router.refresh();
    });
  };

  // Focus the search box when the list opens.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Close on a click/tap outside the picker.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Keep the keyboard-highlighted option in view.
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-index="${activeIndex}"]`,
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, Math.max(visible.length - 1, 0)));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
        break;
      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        event.preventDefault();
        setActiveIndex(Math.max(visible.length - 1, 0));
        break;
      case "Enter": {
        event.preventDefault();
        const option = visible[activeIndex];
        if (option) choose(option.code);
        break;
      }
      case "Escape":
        event.preventDefault();
        closeList(true);
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  };

  const activeOption = visible[activeIndex];
  const statusIcon = isPending ? (
    <Loader2
      className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0B4650]/50"
      aria-hidden
    />
  ) : (
    <ChevronDown
      className={`h-3.5 w-3.5 shrink-0 text-[#0B4650]/45 transition-transform duration-200 ${
        open ? "rotate-180" : ""
      }`}
      strokeWidth={2.5}
      aria-hidden
    />
  );

  const panel = (
    <div
      className={
        variant === "full"
          ? "mt-2 overflow-hidden rounded-2xl bg-white p-2 ring-1 ring-[#0B4650]/8"
          : "w-[20rem] overflow-hidden rounded-3xl bg-white/97 p-2 shadow-[0_18px_28px_-22px_rgba(11,70,80,0.5)] ring-1 ring-white/90 backdrop-blur-2xl"
      }
    >
      {variant === "compact" ? (
        <div className="flex items-center gap-3 rounded-2xl bg-[#F9F8F6]/85 p-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0B4650] text-[#FFD3B6]">
            <Globe2 className="h-4 w-4" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-sm font-extrabold text-[#0B4650]">
              Show events for
            </span>
            <span className="block text-xs font-semibold text-[#0B4650]/55">
              Local events first, the rest as International
            </span>
          </span>
        </div>
      ) : null}

      <div className="relative mt-2">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0B4650]/40"
          aria-hidden
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            activeOption ? `${baseId}-opt-${activeOption.code}` : undefined
          }
          aria-label="Search countries"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onInputKeyDown}
          placeholder="Search countries…"
          autoComplete="off"
          spellCheck={false}
          className="w-full rounded-2xl bg-[#F9F8F6] py-2.5 pl-9 pr-3 text-sm font-semibold text-[#0B4650] outline-none ring-1 ring-[#0B4650]/8 placeholder:font-medium placeholder:text-[#0B4650]/40 focus:ring-2 focus:ring-[#0B4650]/25"
        />
      </div>

      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label="Countries"
        className="mt-2 max-h-72 overflow-y-auto overscroll-contain pr-0.5"
      >
        {visible.length === 0 ? (
          <li className="px-3 py-6 text-center text-sm font-semibold text-[#0B4650]/50">
            No country matches &ldquo;{query.trim()}&rdquo;
          </li>
        ) : (
          visible.map((option, index) => {
            const selected = option.code === value;
            const active = index === activeIndex;
            return (
              <li
                key={option.code}
                id={`${baseId}-opt-${option.code}`}
                role="option"
                aria-selected={selected}
                data-index={index}
                onPointerMove={() => setActiveIndex(index)}
                onClick={() => choose(option.code)}
                className={`flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 text-sm transition-colors ${
                  selected
                    ? "bg-[#E0F2F1]/70 font-extrabold text-[#0B4650]"
                    : active
                      ? "bg-[#0B4650]/4.5 font-semibold text-[#0B4650]"
                      : "font-semibold text-[#0B4650]/72"
                }`}
              >
                <span aria-hidden className="text-base leading-none">
                  {option.flag}
                </span>
                <span className="min-w-0 flex-1 truncate">{option.name}</span>
                {selected ? (
                  <Check
                    className="h-4 w-4 shrink-0 text-[#F28F6B]"
                    strokeWidth={3}
                    aria-hidden
                  />
                ) : (
                  <span className="text-[11px] font-bold text-[#0B4650]/35">
                    {option.code}
                  </span>
                )}
              </li>
            );
          })
        )}
      </ul>
    </div>
  );

  if (variant === "full") {
    return (
      <div ref={rootRef} className={className}>
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => (open ? closeList(false) : openList())}
          aria-busy={isPending || undefined}
          className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#F9F8F6] px-3 py-3 text-left ring-1 ring-[#0B4650]/8 transition-colors hover:bg-[#E0F2F1]/50 focus:outline-none focus:ring-2 focus:ring-[#0B4650]/25"
        >
          <span className="text-xs font-bold uppercase tracking-wide text-[#0B4650]/58">
            Show events for
          </span>
          <span className="flex min-w-0 items-center gap-2 text-sm font-extrabold text-[#0B4650]">
            <span aria-hidden className="text-base leading-none">
              {flag}
            </span>
            <span className="truncate">{name}</span>
            {statusIcon}
          </span>
        </button>
        {open ? panel : null}
      </div>
    );
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Show events for: ${name}. Change country`}
        title={open ? undefined : `Showing events for ${name}`}
        onClick={() => (open ? closeList(false) : openList())}
        aria-busy={isPending || undefined}
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-bold text-[#0B4650] ring-1 transition-colors focus:outline-none focus:ring-2 focus:ring-[#0B4650]/25 ${
          open
            ? "bg-white ring-[#0B4650]/15"
            : "bg-white/80 ring-[#0B4650]/8 hover:bg-white"
        }`}
      >
        <span aria-hidden className="text-base leading-none">
          {flag}
        </span>
        <span className="hidden max-w-32 truncate xl:inline">{name}</span>
        <span className="xl:hidden">{value}</span>
        {statusIcon}
      </button>
      <div
        className={`absolute right-0 top-full z-50 pt-3 transition-all duration-200 ease-out ${
          open
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none -translate-y-1 opacity-0"
        }`}
      >
        {open ? panel : null}
      </div>
    </div>
  );
}
