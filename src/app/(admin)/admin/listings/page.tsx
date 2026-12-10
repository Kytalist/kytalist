"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Heart,
  Inbox,
  MousePointerClick,
  Pencil,
  Plus,
  Search,
  Star,
  Upload,
  UserRound,
  X,
  XCircle,
} from "lucide-react";
import {
  useAdminRole,
  useAdminViewer,
} from "@/components/admin/AdminRoleContext";
import { notifyReviewCountChanged } from "@/components/admin/usePendingReviewCount";
import { AdminErrorBanner } from "@/components/admin/AdminErrorBanner";
import {
  BulkActionBar,
  BulkDeleteDialog,
  BulkResultBanner,
  BulkReviewDialog,
  SelectCheckbox,
  canSendForReview,
  type BulkOutcome,
} from "@/components/admin/ListingBulkActions";
import {
  addedAtOf,
  formatShortDate,
  personName,
  reviewOutcomeLabel,
  reviewOutcomeOf,
  type ReviewOutcome,
} from "@/lib/admin/attribution";
import {
  formatAdminDateTime,
  getListingStatusMeta,
} from "@/lib/admin/listingStatus";
import { listingCountsOf } from "@/lib/admin/contributors";
import {
  parseReviewAction,
  reviewCountsOf,
  reviewedByLabel,
} from "@/lib/admin/reviewers";
import {
  adminApproveSubmission,
  adminBulkDeleteListings,
  adminBulkSendForReview,
  adminGetListingCountries,
  adminListListings,
  adminListUsers,
  adminUpdateListing,
} from "@/lib/api/adminApi";
import type {
  AdminListing,
  AdminUser,
  BulkListingFailure,
  ListingCountryCount,
  ReviewPerson,
} from "@/lib/api/adminTypes";
import { ApiError } from "@/lib/api/client";
import { getSupabaseAccessToken } from "@/lib/supabase/client";
import {
  countryFlag,
  countryName,
  normalizeCountryCode,
} from "@/lib/countries";
import { deriveInitials, deriveLogoStyle } from "@/lib/visual";

const limit = 25;

const categoryTint: Record<string, string> = {
  academic: "bg-[#D6ECFB] text-[#1F6FB2]",
  professional: "bg-[#E4D7F4] text-[#5E3BB4]",
  competition: "bg-[#FFF3C9] text-[#B08D1A]",
  opportunity: "bg-[#A3E4D7]/50 text-[#0B4650]",
};

const statusFilters = [
  { value: "", label: "All" },
  { value: "draft", label: "Pending" },
  { value: "pending_review", label: "In review" },
  { value: "published", label: "Published" },
  { value: "rejected", label: "Rejected" },
];

const categories = [
  { value: "", label: "All categories" },
  { value: "academic", label: "Academic" },
  { value: "professional", label: "Professional" },
  { value: "competition", label: "Competition" },
  { value: "opportunity", label: "Opportunity" },
];

const inputClass =
  "rounded-xl border border-[#0B4650]/15 bg-white px-3.5 py-2.5 text-sm font-medium text-[#0B4650] outline-none transition-colors placeholder:text-[#0B4650]/35 focus:border-[#0B4650]/35 focus:ring-4 focus:ring-[#0B4650]/5";

function compact(value: number): string {
  if (value >= 1000) {
    const n = value / 1000;
    return `${n >= 10 ? Math.round(n) : n.toFixed(1)}k`;
  }
  return String(value);
}

function formatUpdated(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function ListingThumb({
  src,
  title,
  seed,
}: {
  src: string | null;
  title: string;
  seed: string;
}) {
  const [failed, setFailed] = useState(false);
  const style = deriveLogoStyle(seed);

  if (!src || failed) {
    return (
      <span
        aria-hidden
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl font-display text-xs font-bold ${style.tint} ${style.text}`}
      >
        {deriveInitials(title, 2)}
      </span>
    );
  }

  return (
    <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-2xl bg-[#0B4650]/5">
      <Image
        src={src}
        alt=""
        fill
        sizes="44px"
        className="object-cover"
        unoptimized
        onError={() => setFailed(true)}
      />
    </span>
  );
}

function pickValue(
  value: string | null,
  options: { value: string }[],
): string {
  return value && options.some((o) => o.value === value) ? value : "";
}

/** Plain-text attribution line; renders "—" when nothing is known. */
function AddedByCell({ row }: { row: AdminListing }) {
  const who = personName(row.addedBy);
  const when = addedAtOf(row);
  return (
    <div className="min-w-0" title={row.addedBy?.email ?? undefined}>
      <p className="max-w-[160px] truncate text-xs font-semibold text-[#0B4650]">
        {who ?? "—"}
      </p>
      {when ? (
        <p
          className="text-[11px] font-medium text-[#0B4650]/50"
          title={formatAdminDateTime(when) ?? undefined}
        >
          {formatShortDate(when)}
        </p>
      ) : null}
    </div>
  );
}

const outcomeTone: Record<NonNullable<ReviewOutcome>["kind"], string> = {
  accepted: "text-[#0B8A6B]",
  rejected: "text-[#B4532A]",
  auto: "text-[#0B4650]/60",
};

function ReviewedCell({ row }: { row: AdminListing }) {
  const outcome = reviewOutcomeOf(row);
  const label = reviewOutcomeLabel(outcome);
  if (!outcome || !label) {
    return <span className="text-xs font-medium text-[#0B4650]/35">—</span>;
  }
  const by = outcome.kind === "auto" ? null : outcome.by;
  return (
    <div className="min-w-0" title={by?.email ?? undefined}>
      <p
        className={`max-w-[180px] truncate text-xs font-semibold ${outcomeTone[outcome.kind]}`}
      >
        {label}
      </p>
      {outcome.at ? (
        <p
          className="text-[11px] font-medium text-[#0B4650]/50"
          title={formatAdminDateTime(outcome.at) ?? undefined}
        >
          {formatShortDate(outcome.at)}
        </p>
      ) : null}
    </div>
  );
}

/** Compact attribution for narrow screens, under the listing title. */
function AttributionLine({ row }: { row: AdminListing }) {
  const who = personName(row.addedBy);
  const when = formatShortDate(addedAtOf(row));
  const review = reviewOutcomeLabel(reviewOutcomeOf(row));
  const added = who
    ? `Added by ${who}${when ? ` · ${when}` : ""}`
    : when
      ? `Added ${when}`
      : null;
  const parts = [added, review].filter(Boolean);
  if (parts.length === 0) return null;
  return (
    <p className="max-w-[260px] truncate text-[11px] font-medium text-[#0B4650]/45 xl:hidden">
      {parts.join(" · ")}
    </p>
  );
}

export default function AdminListingsPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm font-medium text-[#0B4650]/70">Loading…</p>
      }
    >
      <ListingsTable />
    </Suspense>
  );
}

/**
 * People an admin can filter "Added by" on: staff/admin accounts plus anyone
 * with listings on record. Older API builds ignore `contributors=1` and send
 * every user without counts, so plain users are dropped here.
 */
function contributorOptions(users: AdminUser[]): AdminUser[] {
  return users.filter((u) => {
    const c = listingCountsOf(u);
    return u.role !== "user" || (c !== null && c.total > 0);
  });
}

function ListingsTable() {
  const viewerRole = useAdminRole();
  const viewer = useAdminViewer();
  const isAdmin = viewerRole === "admin";
  // Admins and staff both review and publish events.
  const canPublish = viewerRole === "admin" || viewerRole === "staff";
  const router = useRouter();
  const searchParams = useSearchParams();
  // Filters live in the URL so they survive reloads, back/forward and links
  // (e.g. from the dashboard's "My events" card).
  const status = pickValue(searchParams.get("status"), statusFilters);
  const category = pickValue(searchParams.get("category"), categories);
  const q = searchParams.get("q")?.trim() ?? "";
  // "" (all), "online" (no country) or an ISO-2 code; anything else is ignored.
  const rawCountry = searchParams.get("country")?.trim() ?? "";
  const country =
    rawCountry.toLowerCase() === "online"
      ? "online"
      : (normalizeCountryCode(rawCountry) ?? "");
  const mineParam = searchParams.get("mine");
  const addedByParam = searchParams.get("addedBy")?.trim() ?? "";
  // Whose reviews (audit log): "" (no filter), "me", or a user id. Admins and
  // staff alike; the viewer's own id is shown as "me".
  const reviewedByParam = searchParams.get("reviewedBy")?.trim() ?? "";
  const reviewedBy =
    viewer && reviewedByParam === viewer.id ? "me" : reviewedByParam;
  // Only meaningful with `reviewedBy`; "" = approved, rejected or published.
  const reviewAction = reviewedBy
    ? parseReviewAction(searchParams.get("reviewAction"))
    : "";
  // Whose listings: "" (anyone), "me", or a user id.
  // - Staff: the Mine/All toggle (`mine`), Mine by default; `addedBy` is ignored.
  // - Admins: the "Added by" select (`addedBy`); `mine=1` from older links
  //   still means "me". Their own id is shown as "me".
  let addedBy: string;
  if (isAdmin) {
    const raw = addedByParam || (mineParam === "1" ? "me" : "");
    addedBy = viewer && raw === viewer.id ? "me" : raw;
  } else {
    // Mine by default, except when following a "reviewed by" link: those
    // listings were mostly added by other people.
    const mineOn =
      mineParam === "1" ? true : mineParam === "0" ? false : !reviewedBy;
    addedBy = mineOn ? "me" : "";
  }
  const mine = addedBy === "me";
  const otherUser = addedBy !== "" && !mine;

  const [contributors, setContributors] = useState<AdminUser[]>([]);
  const [countryCounts, setCountryCounts] = useState<ListingCountryCount[]>(
    [],
  );

  const [items, setItems] = useState<AdminListing[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({
    total: 0,
    published: 0,
    draft: 0,
    pending: 0,
    rejected: 0,
  });
  // Pagination resets whenever the filter set changes.
  const filterKey = `${status}|${category}|${country}|${q}|${addedBy}|${reviewedBy}|${reviewAction}`;
  const [page, setPage] = useState({ key: filterKey, offset: 0 });
  const offset = page.key === filterKey ? page.offset : 0;
  const setOffset = (next: number | ((o: number) => number)) =>
    setPage((p) => {
      const current = p.key === filterKey ? p.offset : 0;
      return {
        key: filterKey,
        offset: typeof next === "function" ? next(current) : next,
      };
    });
  const [qDraft, setQDraft] = useState(q);
  const [syncedQ, setSyncedQ] = useState(q);
  if (syncedQ !== q) {
    // The URL changed underneath us (back/forward, Clear): mirror it.
    setSyncedQ(q);
    setQDraft(q);
  }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Bulk selection is scoped to the visible page: changing filters or page
  // drops it, so an action never touches rows the user can't see.
  const selectionKey = `${filterKey}|${offset}`;
  const [selection, setSelection] = useState<{
    key: string;
    ids: Set<string>;
  }>({ key: selectionKey, ids: new Set() });
  const selectedIds =
    selection.key === selectionKey ? selection.ids : new Set<string>();
  const selectedRows = items.filter((row) => selectedIds.has(row.id));
  const [bulkBusy, setBulkBusy] = useState<"delete" | "review" | null>(null);
  const [bulkDialog, setBulkDialog] = useState<"delete" | "review" | null>(
    null,
  );
  const [bulkOutcome, setBulkOutcome] = useState<BulkOutcome | null>(null);
  const [bulkError, setBulkError] = useState<{
    message: string;
    session: boolean;
  } | null>(null);

  function setSelectedIds(update: (prev: Set<string>) => Set<string>) {
    setSelection((s) => {
      const prev = s.key === selectionKey ? s.ids : new Set<string>();
      return { key: selectionKey, ids: update(prev) };
    });
  }

  function toggleRow(id: string, on: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleAllOnPage(on: boolean) {
    setSelectedIds(() => (on ? new Set(items.map((r) => r.id)) : new Set()));
  }

  function updateQuery(patch: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const qs = next.toString();
    router.replace(qs ? `/admin/listings?${qs}` : "/admin/listings", {
      scroll: false,
    });
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminListListings(token, {
        ...(status ? { status } : {}),
        ...(category ? { category } : {}),
        ...(country ? { country } : {}),
        ...(q ? { q } : {}),
        ...(addedBy ? { addedBy } : {}),
        ...(reviewedBy ? { reviewedBy } : {}),
        ...(reviewAction ? { reviewAction } : {}),
        limit,
        offset,
      });
      if (res.data.length === 0 && offset > 0 && res.meta.total > 0) {
        // The page emptied out (e.g. after a bulk delete): step back.
        setOffset(Math.floor((res.meta.total - 1) / limit) * limit);
        return;
      }
      setItems(res.data);
      setTotal(res.meta.total);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load listings");
    } finally {
      setLoading(false);
    }
  }, [status, category, country, q, addedBy, reviewedBy, reviewAction, offset]);

  const loadCounts = useCallback(async () => {
    try {
      const token = await getSupabaseAccessToken();
      const scope = {
        ...(addedBy ? { addedBy } : {}),
        ...(reviewedBy ? { reviewedBy } : {}),
        ...(reviewAction ? { reviewAction } : {}),
      };
      const [all, published, draft, pending, rejected] = await Promise.all([
        adminListListings(token, { ...scope, limit: 1 }),
        adminListListings(token, { ...scope, status: "published", limit: 1 }),
        adminListListings(token, { ...scope, status: "draft", limit: 1 }),
        adminListListings(token, {
          ...scope,
          status: "pending_review",
          limit: 1,
        }),
        adminListListings(token, { ...scope, status: "rejected", limit: 1 }),
      ]);
      setCounts({
        total: all.meta.total,
        published: published.meta.total,
        draft: draft.meta.total,
        pending: pending.meta.total,
        rejected: rejected.meta.total,
      });
    } catch {
      // Counts are decorative; a failure here should not block the table.
    }
  }, [addedBy, reviewedBy, reviewAction]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getSupabaseAccessToken();
        const res = await adminGetListingCountries(token);
        if (!cancelled) setCountryCounts(res.data);
      } catch {
        // The select still offers All / Online (and the current choice).
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getSupabaseAccessToken();
        const res = await adminListUsers(token, {
          contributors: 1,
          sort: "added",
          limit: 200,
        });
        if (!cancelled) setContributors(contributorOptions(res.data));
      } catch {
        // The select still offers Anyone / Me without the list.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  // Admins: names for a "reviewed by" id that isn't a contributor (staff can't
  // list users; they fall back to names on the loaded rows).
  const reviewedByOther = reviewedBy !== "" && reviewedBy !== "me";
  const [reviewers, setReviewers] = useState<AdminUser[]>([]);
  useEffect(() => {
    if (!isAdmin || !reviewedByOther) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getSupabaseAccessToken();
        const res = await adminListUsers(token, {
          reviewers: 1,
          sort: "reviewed",
          limit: 200,
        });
        if (!cancelled) {
          setReviewers(
            res.data.filter((u) => u.role !== "user" || reviewCountsOf(u)),
          );
        }
      } catch {
        // The chip falls back to a generic name.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, reviewedByOther]);

  const otherContributors = contributors.filter((u) => u.id !== viewer?.id);
  // Name for the "Added by" chip: from the contributor list, else from a
  // loaded row, else a generic label (e.g. an id typed into the URL).
  const selectedPerson = otherUser
    ? (contributors.find((u) => u.id === addedBy) ??
      items.find((row) => row.addedBy?.id === addedBy)?.addedBy ??
      null)
    : null;
  const addedByName = mine
    ? "Me"
    : otherUser
      ? (personName(selectedPerson) ?? "Selected user")
      : null;

  // Name for the "Reviewed by" chip, same fallbacks as "Added by".
  const reviewerPerson: ReviewPerson | null = reviewedByOther
    ? (reviewers.find((u) => u.id === reviewedBy) ??
      contributors.find((u) => u.id === reviewedBy) ??
      items
        .flatMap((row) => [row.reviewedBy, row.sentForReviewBy, row.addedBy])
        .find((p) => p?.id === reviewedBy) ??
      null)
    : null;
  const reviewerName =
    reviewedBy === "me"
      ? "me"
      : reviewedByOther
        ? (personName(reviewerPerson) ?? "Selected user")
        : null;
  const reviewedByText = reviewerName
    ? `${reviewedByLabel(reviewAction)} ${reviewerName}`
    : null;

  function clearReviewedBy() {
    updateQuery({ reviewedBy: null, reviewAction: null });
  }

  function setAddedBy(value: string) {
    updateQuery({ addedBy: value || null, mine: null });
  }

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    updateQuery({ q: qDraft.trim() || null });
  }

  function clearFilters() {
    setQDraft("");
    updateQuery({ q: null, status: null, category: null, country: null });
  }

  async function toggleFeatured(row: AdminListing) {
    setBusyId(row.id);
    setError(null);
    setNotice(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminUpdateListing(token, row.id, {
        featured: !row.featured,
      });
      setItems((prev) =>
        prev.map((item) => (item.id === row.id ? res.data : item)),
      );
      setNotice(
        res.data.featured
          ? `“${row.title}” is now featured.`
          : `“${row.title}” was removed from featured.`,
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to update featured",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function toggleStatus(row: AdminListing) {
    const nextStatus = row.status === "published" ? "draft" : "published";
    setBusyId(row.id);
    setError(null);
    setNotice(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminUpdateListing(token, row.id, {
        status: nextStatus,
      });
      setItems((prev) =>
        prev.map((item) => (item.id === row.id ? res.data : item)),
      );
      setNotice(
        nextStatus === "published"
          ? `“${row.title}” is now published.`
          : `“${row.title}” moved back to Pending.`,
      );
      await loadCounts();
      if (status) await load();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to update status",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function approveRow(row: AdminListing) {
    setBusyId(row.id);
    setError(null);
    setNotice(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminApproveSubmission(token, row.id);
      setItems((prev) =>
        prev.map((item) =>
          item.id === row.id ? { ...item, ...res.data } : item,
        ),
      );
      setNotice(`“${row.title}” was approved and is now published.`);
      notifyReviewCountChanged();
      await loadCounts();
      if (status) await load();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to approve submission",
      );
    } finally {
      setBusyId(null);
    }
  }

  function describeBulkError(err: unknown, what: string) {
    if (err instanceof ApiError && err.status === 401) {
      return { message: "Your session expired.", session: true };
    }
    return {
      message:
        err instanceof ApiError ? err.message : `Failed to ${what}. Try again.`,
      session: false,
    };
  }

  function withTitles(failed: BulkListingFailure[], rows: AdminListing[]) {
    return failed.map((f) => ({
      ...f,
      displayTitle:
        f.title ?? rows.find((r) => r.id === f.id)?.title ?? `Listing ${f.id}`,
    }));
  }

  async function finishBulk(succeededIds: string[]) {
    // Keep failed rows selected so they're easy to find and retry.
    const done = new Set(succeededIds);
    setSelectedIds((prev) => new Set([...prev].filter((id) => !done.has(id))));
    if (succeededIds.length > 0) notifyReviewCountChanged();
    await Promise.all([load(), loadCounts()]);
  }

  async function runBulkDelete() {
    const rows = selectedRows;
    if (rows.length === 0) return;
    setBulkBusy("delete");
    setBulkError(null);
    setBulkOutcome(null);
    setNotice(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminBulkDeleteListings(
        token,
        rows.map((r) => r.id),
      );
      setBulkOutcome({
        kind: "delete",
        succeeded: res.data.succeeded.length,
        autoPublished: 0,
        skipped: 0,
        failed: withTitles(res.data.failed, rows),
      });
      setBulkDialog(null);
      await finishBulk(res.data.succeeded.map((s) => s.id));
    } catch (err) {
      setBulkDialog(null);
      setBulkError(describeBulkError(err, "delete the listings"));
    } finally {
      setBulkBusy(null);
    }
  }

  async function runBulkReview(note: string) {
    const rows = selectedRows;
    const eligible = rows.filter(canSendForReview);
    if (eligible.length === 0) return;
    setBulkBusy("review");
    setBulkError(null);
    setBulkOutcome(null);
    setNotice(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminBulkSendForReview(
        token,
        eligible.map((r) => r.id),
        note,
      );
      setBulkOutcome({
        kind: "review",
        succeeded: res.data.succeeded.length,
        autoPublished: res.data.succeeded.filter(
          (s) => s.status === "published",
        ).length,
        skipped: rows.length - eligible.length,
        failed: withTitles(res.data.failed, rows),
      });
      setBulkDialog(null);
      await finishBulk(res.data.succeeded.map((s) => s.id));
    } catch (err) {
      setBulkDialog(null);
      setBulkError(describeBulkError(err, "send the listings for review"));
    } finally {
      setBulkBusy(null);
    }
  }

  const pageIds = loading ? [] : items.map((r) => r.id);
  const selectedOnPage = pageIds.filter((id) => selectedIds.has(id)).length;
  const allOnPageSelected =
    pageIds.length > 0 && selectedOnPage === pageIds.length;

  const filtersActive = Boolean(q || status || category || country);
  const countryOptions = countryCounts.filter(
    (c): c is { country: string; count: number } => c.country !== null,
  );
  // Each card also filters the table to its status.
  const stats = [
    {
      status: "",
      label: reviewedByText
        ? reviewedByText
        : mine
          ? "Added by me"
          : otherUser
            ? `Added by ${addedByName}`
            : "Total",
      value: counts.total,
      icon: FileText,
      tint: "bg-[#0B4650] text-white",
    },
    {
      status: "draft",
      label: "Pending",
      value: counts.draft,
      icon: Archive,
      tint: "bg-[#FFF3C9] text-[#B08D1A]",
    },
    {
      status: "pending_review",
      label: "In review",
      value: counts.pending,
      icon: Inbox,
      tint: "bg-[#D6ECFB] text-[#1F6FB2]",
    },
    {
      status: "published",
      label: "Published",
      value: counts.published,
      icon: Globe,
      tint: "bg-[#A3E4D7]/50 text-[#0B4650]",
    },
    {
      status: "rejected",
      label: "Rejected",
      value: counts.rejected,
      icon: XCircle,
      tint: "bg-[#FFE4C4]/70 text-[#B4532A]",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4650]/45">
            Content
          </p>
          <h1 className="font-display text-2xl font-bold text-[#0B4650]">
            Listings
          </h1>
          <p className="mt-1 max-w-xl text-sm text-[#0B4650]/65">
            Create, publish, and feature the opportunities shown on the site.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/listings/import"
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#0B4650] shadow-sm ring-1 ring-[#0B4650]/12 transition-colors hover:bg-[#F9F8F6]"
          >
            <Upload className="h-4 w-4" aria-hidden />
            Import CSV
          </Link>
          <Link
            href="/admin/listings/new"
            className="inline-flex items-center gap-2 rounded-full bg-[#0B4650] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#062E35]"
          >
            <Plus className="h-4 w-4" aria-hidden />
            New listing
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map(({ status: cardStatus, label, value, icon: Icon, tint }) => (
          <button
            key={label}
            type="button"
            aria-pressed={status === cardStatus}
            onClick={() => updateQuery({ status: cardStatus || null })}
            className={`flex items-center gap-3 rounded-3xl bg-white p-4 text-left shadow-sm ring-1 transition-colors hover:bg-[#F9F8F6] ${
              status === cardStatus
                ? "ring-2 ring-[#0B4650]/35"
                : "ring-[#0B4650]/8"
            }`}
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${tint}`}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p
                className="truncate text-[11px] font-semibold text-[#0B4650]/55"
                title={label}
              >
                {label}
              </p>
              <p className="font-display text-lg font-bold leading-tight text-[#0B4650]">
                {value}
              </p>
            </div>
          </button>
        ))}
      </div>

      <div className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-[#0B4650]/8 md:p-5">
        <div className="flex flex-wrap items-center gap-3">
          {isAdmin ? (
            <>
              <label className="sr-only" htmlFor="listing-added-by">
                Added by
              </label>
              <select
                id="listing-added-by"
                value={addedBy}
                onChange={(e) => setAddedBy(e.target.value)}
                className={`${inputClass} max-w-full cursor-pointer rounded-full py-2.5 sm:max-w-[240px]`}
              >
                <option value="">Added by: Anyone</option>
                <option value="me">Added by: Me</option>
                {otherUser &&
                !otherContributors.some((u) => u.id === addedBy) ? (
                  <option value={addedBy}>Added by: {addedByName}</option>
                ) : null}
                {otherContributors.length > 0 ? (
                  <optgroup label="Contributors">
                    {otherContributors.map((u) => {
                      const c = listingCountsOf(u);
                      return (
                        <option key={u.id} value={u.id}>
                          {personName(u) ?? u.id}
                          {c ? ` (${c.total})` : ""}
                        </option>
                      );
                    })}
                  </optgroup>
                ) : null}
              </select>
            </>
          ) : (
          <div
            role="group"
            aria-label="Whose listings"
            className="flex items-center gap-1 rounded-full bg-[#F9F8F6] p-1 ring-1 ring-[#0B4650]/10"
          >
            {[
              { value: true, label: "Mine" },
              { value: false, label: "All" },
            ].map((f) => {
              const active = mine === f.value;
              return (
                <button
                  key={f.label}
                  type="button"
                  aria-pressed={active}
                  title={f.value ? "Listings added by me" : "Everyone's listings"}
                  onClick={() => updateQuery({ mine: f.value ? "1" : "0" })}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "bg-[#0B4650] text-white shadow-sm"
                      : "text-[#0B4650]/70 hover:bg-white hover:text-[#0B4650]"
                  }`}
                >
                  {f.value ? (
                    <UserRound className="h-3.5 w-3.5" aria-hidden />
                  ) : null}
                  {f.label}
                </button>
              );
            })}
          </div>
          )}

          <form
            onSubmit={onSearch}
            className="relative flex min-w-[220px] flex-1 items-center"
          >
            <Search
              className="pointer-events-none absolute left-4 h-4 w-4 text-[#0B4650]/40"
              aria-hidden
            />
            <input
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
              placeholder="Search title or organisation"
              aria-label="Search listings"
              className={`${inputClass} w-full rounded-full py-2.5 pl-11 pr-4`}
            />
          </form>

          <div
            role="group"
            aria-label="Filter by status"
            className="flex flex-wrap items-center gap-1 rounded-full bg-[#F9F8F6] p-1 ring-1 ring-[#0B4650]/10"
          >
            {statusFilters.map((f) => {
              const active = status === f.value;
              return (
                <button
                  key={f.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateQuery({ status: f.value || null })}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "bg-[#0B4650] text-white shadow-sm"
                      : "text-[#0B4650]/70 hover:bg-white hover:text-[#0B4650]"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <label className="sr-only" htmlFor="listing-category">
            Filter by category
          </label>
          <select
            id="listing-category"
            value={category}
            onChange={(e) =>
              updateQuery({ category: e.target.value || null })
            }
            className={`${inputClass} cursor-pointer rounded-full py-2.5`}
          >
            {categories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="listing-country">
            Filter by country
          </label>
          <select
            id="listing-country"
            value={country}
            onChange={(e) => updateQuery({ country: e.target.value || null })}
            className={`${inputClass} max-w-[16rem] cursor-pointer rounded-full py-2.5`}
          >
            <option value="">All countries</option>
            <option value="online">🌐 Online / worldwide</option>
            {country &&
            country !== "online" &&
            !countryOptions.some((c) => c.country === country) ? (
              <option value={country}>
                {countryFlag(country)} {countryName(country)}
              </option>
            ) : null}
            {countryOptions.map((c) => (
              <option key={c.country} value={c.country}>
                {countryFlag(c.country)} {countryName(c.country)} ({c.count})
              </option>
            ))}
          </select>

          {filtersActive ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold text-[#0B4650]/60 transition-colors hover:bg-[#0B4650]/8 hover:text-[#0B4650]"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
              Clear
            </button>
          ) : null}
        </div>
        {(isAdmin && addedByName) || reviewedByText ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {isAdmin && addedByName ? (
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#0B4650]/8 py-1 pl-3 pr-1 text-xs font-semibold text-[#0B4650]">
                <UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span
                  className="truncate"
                  title={selectedPerson?.email ?? undefined}
                >
                  Added by: {addedByName}
                </span>
                <button
                  type="button"
                  onClick={() => setAddedBy("")}
                  aria-label="Remove the Added by filter"
                  title="Remove filter"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#0B4650]/60 transition-colors hover:bg-[#0B4650]/10 hover:text-[#0B4650]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </span>
            ) : null}
            {reviewedByText ? (
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#0B4650]/8 py-1 pl-3 pr-1 text-xs font-semibold text-[#0B4650]">
                <ClipboardCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span
                  className="truncate"
                  title={reviewerPerson?.email ?? undefined}
                >
                  {reviewedByText}
                </span>
                <button
                  type="button"
                  onClick={clearReviewedBy}
                  aria-label={`Remove the ${reviewedByLabel(reviewAction)} filter`}
                  title="Remove filter"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#0B4650]/60 transition-colors hover:bg-[#0B4650]/10 hover:text-[#0B4650]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl bg-[#A3E4D7]/35 px-4 py-3 text-sm font-semibold text-[#0B4650]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0B8A6B]" aria-hidden />
          {notice}
        </div>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl bg-[#FFE4C4]/70 px-4 py-3 text-sm font-semibold text-[#8C3F24]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
          {error}
        </div>
      ) : null}
      {bulkOutcome ? (
        <BulkResultBanner
          outcome={bulkOutcome}
          onDismiss={() => setBulkOutcome(null)}
        />
      ) : null}
      {bulkError ? (
        <AdminErrorBanner
          message={bulkError.message}
          session={bulkError.session}
          onDismiss={() => setBulkError(null)}
        />
      ) : null}

      <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-[#0B4650]/8">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm xl:min-w-[1120px]">
            <thead>
              <tr className="border-b border-[#0B4650]/8 bg-[#F9F8F6]/70 text-[11px] font-bold uppercase tracking-wider text-[#0B4650]/50">
                <th scope="col" className="w-10 py-3.5 pl-5 pr-0">
                  <SelectCheckbox
                    checked={allOnPageSelected}
                    indeterminate={selectedOnPage > 0 && !allOnPageSelected}
                    disabled={pageIds.length === 0 || bulkBusy !== null}
                    onChange={(on) => toggleAllOnPage(on)}
                    label={
                      allOnPageSelected
                        ? "Deselect all listings on this page"
                        : "Select all listings on this page"
                    }
                  />
                </th>
                <th scope="col" className="px-5 py-3.5">Listing</th>
                <th scope="col" className="px-5 py-3.5">Category</th>
                <th scope="col" className="px-5 py-3.5">Status</th>
                <th scope="col" className="hidden px-5 py-3.5 xl:table-cell">
                  Added by
                </th>
                <th scope="col" className="hidden px-5 py-3.5 xl:table-cell">
                  Reviewed
                </th>
                <th scope="col" className="px-5 py-3.5">Engagement</th>
                <th scope="col" className="px-5 py-3.5">Featured</th>
                <th scope="col" className="px-5 py-3.5">Updated</th>
                <th scope="col" className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 6 }).map((_, i) => (
                    <tr
                      key={`skeleton-${i}`}
                      className="border-b border-[#0B4650]/5"
                    >
                      <td colSpan={10} className="px-5 py-3">
                        <div className="h-10 animate-pulse rounded-xl bg-[#0B4650]/5" />
                      </td>
                    </tr>
                  ))
                : null}

              {!loading && items.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-5 py-14 text-center">
                    <FileText
                      className="mx-auto h-8 w-8 text-[#0B4650]/25"
                      aria-hidden
                    />
                    <p className="mt-3 text-sm font-semibold text-[#0B4650]/70">
                      {filtersActive
                        ? "No listings match these filters."
                        : reviewedByText
                          ? `No listings ${reviewedByText.charAt(0).toLowerCase()}${reviewedByText.slice(1)}${mine ? " that you added" : otherUser ? ` that ${addedByName} added` : ""}.`
                          : mine
                          ? "You haven't added any listings yet."
                          : otherUser
                            ? `${addedByName} hasn't added any listings yet.`
                            : "No listings yet."}
                    </p>
                    <p className="mt-1 text-xs text-[#0B4650]/50">
                      {filtersActive
                        ? "Try a different search or clear the filters."
                        : reviewedByText
                          ? "Approvals, rejections and publishes show up here."
                          : mine
                          ? "Listings you create or submit from the extension show up here."
                          : otherUser
                            ? "Listings they create or submit from the extension show up here."
                            : "Create the first listing to get started."}
                    </p>
                    {filtersActive ? (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="mt-4 rounded-full bg-[#0B4650]/8 px-4 py-2 text-xs font-semibold text-[#0B4650] transition-colors hover:bg-[#0B4650]/12"
                      >
                        Clear filters
                      </button>
                    ) : (
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      {mine || otherUser || reviewedBy ? (
                        <button
                          type="button"
                          onClick={() =>
                            updateQuery({
                              reviewedBy: null,
                              reviewAction: null,
                              ...(isAdmin
                                ? { addedBy: null, mine: null }
                                : { mine: "0" }),
                            })
                          }
                          className="rounded-full bg-[#0B4650]/8 px-4 py-2 text-xs font-semibold text-[#0B4650] transition-colors hover:bg-[#0B4650]/12"
                        >
                          Show all listings
                        </button>
                      ) : null}
                      <Link
                        href="/admin/listings/new"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#0B4650] px-4 py-2 text-xs font-semibold text-white"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden />
                        New listing
                      </Link>
                      </div>
                    )}
                  </td>
                </tr>
              ) : null}

              {!loading
                ? items.map((row) => {
                    const busy = busyId === row.id;
                    const isSelected = selectedIds.has(row.id);
                    const published = row.status === "published";
                    const statusMeta = getListingStatusMeta(row.status);
                    // Submissions awaiting (or refused in) review are moved
                    // through the review flow, not the publish toggle.
                    const inReview =
                      row.status === "pending_review" ||
                      row.status === "rejected";
                    return (
                      <tr
                        key={row.id}
                        onClick={(e) => {
                          // Row click opens the editor; buttons/links inside the row keep their own action.
                          if (
                            (e.target as HTMLElement).closest(
                              "a, button, input, select, textarea, label",
                            )
                          )
                            return;
                          if (window.getSelection()?.toString()) return; // user is selecting text
                          router.push(
                            `/admin/listings/${encodeURIComponent(row.id)}`,
                          );
                        }}
                        aria-selected={isSelected}
                        className={`cursor-pointer border-b border-[#0B4650]/5 transition-colors last:border-0 ${
                          isSelected
                            ? "bg-[#A3E4D7]/15 hover:bg-[#A3E4D7]/25"
                            : "hover:bg-[#F9F8F6]/60"
                        }`}
                      >
                        <td className="w-10 py-3.5 pl-5 pr-0">
                          <SelectCheckbox
                            checked={isSelected}
                            disabled={bulkBusy !== null}
                            onChange={(on) => toggleRow(row.id, on)}
                            label={`Select ${row.title}`}
                          />
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <ListingThumb
                              src={row.image || null}
                              title={row.title}
                              seed={row.id}
                            />
                            <div className="min-w-0">
                              <Link
                                href={`/admin/listings/${encodeURIComponent(row.id)}`}
                                className="block max-w-[260px] truncate font-semibold text-[#0B4650] hover:underline focus-visible:outline-2 focus-visible:outline-[#0B4650]"
                              >
                                {row.title}
                              </Link>
                              <p className="max-w-[260px] truncate text-xs text-[#0B4650]/55">
                                <span
                                  className="mr-1"
                                  role="img"
                                  aria-label={
                                    row.country
                                      ? countryName(row.country)
                                      : "Online / worldwide"
                                  }
                                  title={
                                    row.country
                                      ? countryName(row.country)
                                      : "Online / worldwide"
                                  }
                                >
                                  {row.country
                                    ? countryFlag(row.country)
                                    : "🌐"}
                                </span>
                                {row.org}
                              </p>
                              <AttributionLine row={row} />
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold capitalize ${
                              categoryTint[row.category] ??
                              "bg-[#0B4650]/6 text-[#0B4650]/60"
                            }`}
                          >
                            {row.category}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${statusMeta.badge}`}
                            title={
                              row.status === "rejected" && row.reviewNote
                                ? `Rejected: ${row.reviewNote}`
                                : undefined
                            }
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`}
                              aria-hidden
                            />
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="hidden px-5 py-3.5 xl:table-cell">
                          <AddedByCell row={row} />
                        </td>
                        <td className="hidden px-5 py-3.5 xl:table-cell">
                          <ReviewedCell row={row} />
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#0B4650]/55">
                            <span
                              className="inline-flex items-center gap-1"
                              title={`${row.viewCount ?? 0} views`}
                              aria-label={`${row.viewCount ?? 0} views`}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden />
                              {compact(row.viewCount ?? 0)}
                            </span>
                            <span
                              className="inline-flex items-center gap-1"
                              title={`${row.clickCount ?? 0} clicks`}
                              aria-label={`${row.clickCount ?? 0} clicks`}
                            >
                              <MousePointerClick
                                className="h-3.5 w-3.5"
                                aria-hidden
                              />
                              {compact(row.clickCount ?? 0)}
                            </span>
                            <span
                              className="inline-flex items-center gap-1"
                              title={`${row.saveCount ?? 0} saves`}
                              aria-label={`${row.saveCount ?? 0} saves`}
                            >
                              <Heart className="h-3.5 w-3.5" aria-hidden />
                              {compact(row.saveCount ?? 0)}
                            </span>
                            <span
                              className="inline-flex items-center gap-1"
                              title={`${row.applicationCount ?? 0} applications`}
                              aria-label={`${row.applicationCount ?? 0} applications`}
                            >
                              <FileText className="h-3.5 w-3.5" aria-hidden />
                              {compact(row.applicationCount ?? 0)}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => toggleFeatured(row)}
                            aria-pressed={row.featured}
                            aria-label={
                              row.featured
                                ? "Remove from featured"
                                : "Mark as featured"
                            }
                            title={
                              row.featured
                                ? "Remove from featured"
                                : "Mark as featured"
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold transition-colors disabled:opacity-50 ${
                              row.featured
                                ? "bg-[#F28F6B]/18 text-[#B4532A]"
                                : "bg-[#0B4650]/6 text-[#0B4650]/55 hover:bg-[#0B4650]/10 hover:text-[#0B4650]"
                            }`}
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${
                                row.featured ? "fill-current" : ""
                              }`}
                              aria-hidden
                            />
                            {row.featured ? "Featured" : "Feature"}
                          </button>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs font-medium text-[#0B4650]/55">
                          {formatUpdated(row.updatedAt)}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1">
                            {row.status === "pending_review" &&
                            canPublish ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => approveRow(row)}
                                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#0B8A6B] transition-colors hover:bg-[#A3E4D7]/35 disabled:opacity-50"
                              >
                                <CheckCircle2
                                  className="h-3.5 w-3.5"
                                  aria-hidden
                                />
                                Approve
                              </button>
                            ) : null}
                            {!inReview && canPublish ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => toggleStatus(row)}
                              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#0B4650]/70 transition-colors hover:bg-[#0B4650]/8 hover:text-[#0B4650] disabled:opacity-50"
                            >
                              {published ? (
                                <EyeOff className="h-3.5 w-3.5" aria-hidden />
                              ) : (
                                <CheckCircle2
                                  className="h-3.5 w-3.5"
                                  aria-hidden
                                />
                              )}
                              {published ? "Unpublish" : "Publish"}
                            </button>
                            ) : null}
                            <Link
                              href={`/admin/listings/${row.id}`}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#0B4650] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#062E35]"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden />
                              Edit
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                : null}
            </tbody>
          </table>
        </div>
      </div>

      {selectedRows.length > 0 ? (
        <BulkActionBar
          selected={selectedRows}
          busy={bulkBusy}
          onClear={() => setSelectedIds(() => new Set())}
          onSendForReview={() => setBulkDialog("review")}
          onDelete={() => setBulkDialog("delete")}
        />
      ) : null}
      {bulkDialog === "delete" && selectedRows.length > 0 ? (
        <BulkDeleteDialog
          rows={selectedRows}
          busy={bulkBusy === "delete"}
          onCancel={() => setBulkDialog(null)}
          onConfirm={() => void runBulkDelete()}
        />
      ) : null}
      {bulkDialog === "review" && selectedRows.length > 0 ? (
        <BulkReviewDialog
          rows={selectedRows}
          busy={bulkBusy === "review"}
          onCancel={() => setBulkDialog(null)}
          onConfirm={(note) => void runBulkReview(note)}
        />
      ) : null}

      {total > limit ? (
        <div className="flex items-center justify-between gap-4 text-sm font-semibold text-[#0B4650]">
          <button
            type="button"
            disabled={offset === 0}
            onClick={() => setOffset((o) => Math.max(0, o - limit))}
            className="rounded-full bg-white px-4 py-2 shadow-sm ring-1 ring-[#0B4650]/10 transition-colors hover:bg-[#F9F8F6] disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs text-[#0B4650]/60">
            {offset + 1}–{Math.min(offset + limit, total)} of {total}
          </span>
          <button
            type="button"
            disabled={offset + limit >= total}
            onClick={() => setOffset((o) => o + limit)}
            className="rounded-full bg-white px-4 py-2 shadow-sm ring-1 ring-[#0B4650]/10 transition-colors hover:bg-[#F9F8F6] disabled:opacity-40"
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}
