"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Inbox,
  Pencil,
  RefreshCw,
  UserRound,
  XCircle,
} from "lucide-react";
import { MyReviewStats } from "@/components/admin/MyReviewStats";
import { RejectNoteForm } from "@/components/admin/RejectNoteForm";
import { notifyReviewCountChanged } from "@/components/admin/usePendingReviewCount";
import {
  formatAdminDateTime,
  getListingStatusMeta,
} from "@/lib/admin/listingStatus";
import { safeHttpUrl, urlHost } from "@/lib/admin/safeUrl";
import {
  adminApproveSubmission,
  adminListReview,
  adminRejectSubmission,
} from "@/lib/api/adminApi";
import type { ReviewItem, ReviewStatusFilter } from "@/lib/api/adminTypes";
import { ApiError } from "@/lib/api/client";
import { getSupabaseAccessToken } from "@/lib/supabase/client";
import { deriveInitials, deriveLogoStyle } from "@/lib/visual";

const limit = 20;

const tabs: { value: ReviewStatusFilter; label: string; empty: string }[] = [
  {
    value: "pending_review",
    label: "In review",
    empty:
      "Nothing waiting for review. Listings show up here once they are sent for review.",
  },
  {
    value: "rejected",
    label: "Rejected",
    empty: "No rejected listings.",
  },
  {
    value: "published",
    label: "Recently approved",
    empty: "No approved listings yet.",
  },
];

const categoryTint: Record<string, string> = {
  academic: "bg-[#D6ECFB] text-[#1F6FB2]",
  professional: "bg-[#E4D7F4] text-[#5E3BB4]",
  competition: "bg-[#FFF3C9] text-[#B08D1A]",
  opportunity: "bg-[#A3E4D7]/50 text-[#0B4650]",
};

function parseTab(value: string | null): ReviewStatusFilter {
  return tabs.some((t) => t.value === value)
    ? (value as ReviewStatusFilter)
    : "pending_review";
}

/** Date-only listing values are stored as UTC midnight. */
function formatDay(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function eventDates(item: ReviewItem): string | null {
  const start = formatDay(item.eventStartAt);
  const end = formatDay(item.eventEndAt);
  if (start && end && start !== end) return `${start} – ${end}`;
  return start ?? end;
}

function humanizeType(t: string): string {
  return t.replace(/([a-z])([A-Z])/g, "$1 $2");
}

/** Rough markdown → plain text, for a short preview of untrusted copy. */
function plainPreview(markdown: string | undefined, max = 280): string {
  if (!markdown) return "";
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

function personLabel(
  p: { name: string | null; email: string } | null,
): string | null {
  if (!p) return null;
  return p.name ? `${p.name} (${p.email})` : p.email;
}

function Thumb({ src, title, seed }: { src: string | null; title: string; seed: string }) {
  const [failed, setFailed] = useState(false);
  // Relative paths are our own assets; remote ones must be http(s).
  const safeSrc = src?.startsWith("/") ? src : safeHttpUrl(src);
  const style = deriveLogoStyle(seed);

  if (!safeSrc || failed) {
    return (
      <span
        aria-hidden
        className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl font-display text-sm font-bold ${style.tint} ${style.text}`}
      >
        {deriveInitials(title, 2)}
      </span>
    );
  }

  return (
    <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-[#0B4650]/5">
      <Image
        src={safeSrc}
        alt=""
        fill
        sizes="80px"
        className="object-cover"
        unoptimized
        onError={() => setFailed(true)}
      />
    </span>
  );
}

export default function AdminReviewPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm font-medium text-[#0B4650]/70">Loading…</p>
      }
    >
      <ReviewQueue />
    </Suspense>
  );
}

function ReviewQueue() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const status = parseTab(searchParams.get("status"));
  const activeTab = tabs.find((t) => t.value === status) ?? tabs[0];

  const [items, setItems] = useState<ReviewItem[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  // Bumped after each approve / reject so "Your reviews" stays current.
  const [statsKey, setStatsKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminListReview(token, { status, limit, offset });
      setItems(res.data);
      setTotal(res.meta.total);
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Failed to load submissions",
      );
    } finally {
      setLoading(false);
    }
  }, [status, offset]);

  useEffect(() => {
    load();
  }, [load]);

  function selectTab(next: ReviewStatusFilter) {
    if (next === status) return;
    setOffset(0);
    setNotice(null);
    setRejectingId(null);
    router.replace(
      next === "pending_review" ? "/admin/review" : `/admin/review?status=${next}`,
      { scroll: false },
    );
  }

  /** The item left this tab's filter: drop it locally, backfill if needed. */
  function removeFromList(id: string) {
    const remaining = items.filter((i) => i.id !== id);
    setItems(remaining);
    setTotal((t) => Math.max(0, t - 1));
    if (remaining.length === 0 && total - 1 > 0) {
      if (offset > 0) setOffset((o) => Math.max(0, o - limit));
      else void load();
    }
  }

  async function approve(item: ReviewItem) {
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      const token = await getSupabaseAccessToken();
      await adminApproveSubmission(token, item.id);
      removeFromList(item.id);
      setNotice(`“${item.title}” was approved and is now live.`);
      setStatsKey((k) => k + 1);
      notifyReviewCountChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Approve failed");
    } finally {
      setBusyId(null);
    }
  }

  async function reject(item: ReviewItem, note: string) {
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      const token = await getSupabaseAccessToken();
      await adminRejectSubmission(token, item.id, note);
      setRejectingId(null);
      removeFromList(item.id);
      setNotice(`“${item.title}” was rejected.`);
      setStatsKey((k) => k + 1);
      notifyReviewCountChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Reject failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4650]/45">
            Content
          </p>
          <h1 className="font-display text-2xl font-bold text-[#0B4650]">
            Review
          </h1>
          <p className="mt-1 max-w-xl text-sm text-[#0B4650]/65">
            Listings sent for review, oldest first. Approve to publish, or
            reject with a note the sender will see.
          </p>
          <MyReviewStats refreshKey={statsKey} className="mt-3" />
        </div>
        <button
          type="button"
          onClick={() => {
            void load();
            notifyReviewCountChanged();
          }}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-[#0B4650] shadow-sm ring-1 ring-[#0B4650]/10 transition-colors hover:bg-[#F9F8F6] disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            aria-hidden
          />
          Refresh
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Submission status"
        className="inline-flex flex-wrap items-center gap-1 rounded-full bg-white/80 p-1 ring-1 ring-[#0B4650]/10"
      >
        {tabs.map((t) => {
          const active = t.value === status;
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectTab(t.value)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                active
                  ? "bg-[#0B4650] text-white shadow-sm"
                  : "text-[#0B4650]/70 hover:bg-white hover:text-[#0B4650]"
              }`}
            >
              {t.label}
              {active && !loading ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                    active ? "bg-white/20" : "bg-[#0B4650]/8"
                  }`}
                >
                  {total}
                </span>
              ) : null}
            </button>
          );
        })}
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
          className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#FFE4C4]/70 px-4 py-3 text-sm font-semibold text-[#8C3F24]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">{error}</span>
          {!loading && items.length === 0 ? (
            <button
              type="button"
              onClick={() => void load()}
              className="rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-[#8C3F24] hover:bg-white"
            >
              Try again
            </button>
          ) : null}
        </div>
      ) : null}

      <div role="tabpanel" aria-label={activeTab.label} className="space-y-3">
        {loading
          ? Array.from({ length: 3 }).map((_, i) => (
              <div
                key={`skeleton-${i}`}
                className="flex gap-4 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-[#0B4650]/8 md:p-5"
              >
                <div className="h-20 w-20 shrink-0 animate-pulse rounded-2xl bg-[#0B4650]/5" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-4 w-2/3 animate-pulse rounded-lg bg-[#0B4650]/5" />
                  <div className="h-3 w-1/3 animate-pulse rounded-lg bg-[#0B4650]/5" />
                  <div className="h-10 animate-pulse rounded-xl bg-[#0B4650]/5" />
                </div>
              </div>
            ))
          : null}

        {!loading && !error && items.length === 0 ? (
          <div className="rounded-3xl bg-white px-5 py-14 text-center shadow-sm ring-1 ring-[#0B4650]/8">
            <Inbox className="mx-auto h-8 w-8 text-[#0B4650]/25" aria-hidden />
            <p className="mt-3 text-sm font-semibold text-[#0B4650]/70">
              {activeTab.empty}
            </p>
          </div>
        ) : null}

        {!loading
          ? items.map((item) => (
              <ReviewCard
                key={item.id}
                item={item}
                busy={busyId === item.id}
                rejecting={rejectingId === item.id}
                onApprove={() => approve(item)}
                onStartReject={() => {
                  setRejectingId(item.id);
                  setError(null);
                  setNotice(null);
                }}
                onCancelReject={() => setRejectingId(null)}
                onReject={(note) => reject(item, note)}
              />
            ))
          : null}
      </div>

      {total > limit ? (
        <div className="flex items-center justify-between gap-4 text-sm font-semibold text-[#0B4650]">
          <button
            type="button"
            disabled={offset === 0 || loading}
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
            disabled={offset + limit >= total || loading}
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

function ReviewCard({
  item,
  busy,
  rejecting,
  onApprove,
  onStartReject,
  onCancelReject,
  onReject,
}: {
  item: ReviewItem;
  busy: boolean;
  rejecting: boolean;
  onApprove: () => void;
  onStartReject: () => void;
  onCancelReject: () => void;
  onReject: (note: string) => void | Promise<void>;
}) {
  const statusMeta = getListingStatusMeta(item.status);
  const pending = item.status === "pending_review";
  const rejected = item.status === "rejected";
  const published = item.status === "published";
  const sourceUrl = safeHttpUrl(item.sourceUrl);
  const dates = eventDates(item);
  const deadline = formatDay(item.deadlineAt) ?? item.deadline ?? null;
  // Older API builds only send submittedBy/submittedAt; prefer attribution.
  const added = formatAdminDateTime(item.addedAt ?? item.submittedAt);
  const reviewed = formatAdminDateTime(item.reviewedAt);
  const submitter = personLabel(item.addedBy ?? item.submittedBy ?? null);
  const reviewer = personLabel(item.reviewedBy ?? null);
  const sentBy = personLabel(item.sentForReviewBy ?? null);
  const sentAt = formatAdminDateTime(item.sentForReviewAt);
  const preview = plainPreview(item.description ?? item.summary);
  const router = useRouter();
  const editHref = `/admin/listings/${encodeURIComponent(item.id)}`;

  return (
    <article
      onClick={(e) => {
        // Card click opens the editor; buttons, links and the reject form keep their own action.
        if (
          (e.target as HTMLElement).closest(
            "a, button, input, select, textarea, label, form",
          )
        )
          return;
        if (window.getSelection()?.toString()) return; // user is selecting text
        router.push(editHref);
      }}
      className="cursor-pointer rounded-3xl bg-white p-4 shadow-sm ring-1 ring-[#0B4650]/8 transition-shadow hover:shadow-md hover:ring-[#0B4650]/20 md:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row">
        <Thumb src={item.image || null} title={item.title} seed={item.id} />

        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="break-words font-display text-base font-bold leading-snug text-[#0B4650]">
                <Link
                  href={editHref}
                  className="hover:underline focus-visible:outline-2 focus-visible:outline-[#0B4650]"
                >
                  {item.title}
                </Link>
              </h2>
              {item.org ? (
                <p className="truncate text-sm text-[#0B4650]/60">{item.org}</p>
              ) : null}
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${statusMeta.badge}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`}
                aria-hidden
              />
              {statusMeta.label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {item.category ? (
              <span
                className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold capitalize ${
                  categoryTint[item.category] ??
                  "bg-[#0B4650]/6 text-[#0B4650]/60"
                }`}
              >
                {item.category}
              </span>
            ) : null}
            {(item.types ?? []).map((t) => (
              <span
                key={t}
                className="inline-flex rounded-full bg-[#0B4650]/6 px-2.5 py-1 text-[10px] font-bold text-[#0B4650]/70"
              >
                {humanizeType(t)}
              </span>
            ))}
            {item.location ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F9F8F6] px-2.5 py-1 text-[10px] font-semibold text-[#0B4650]/60 ring-1 ring-[#0B4650]/8">
                <Globe className="h-3 w-3" aria-hidden />
                {item.location}
              </span>
            ) : null}
          </div>

          <dl className="grid gap-x-5 gap-y-1 text-xs text-[#0B4650]/65 sm:grid-cols-2">
            <div className="flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#0B4650]/40" aria-hidden />
              <dt className="sr-only">Event dates</dt>
              <dd className="truncate">
                {dates ? `Event ${dates}` : "No event dates"}
                {deadline ? ` · Deadline ${deadline}` : ""}
              </dd>
            </div>
            <div className="flex items-center gap-1.5">
              <UserRound className="h-3.5 w-3.5 shrink-0 text-[#0B4650]/40" aria-hidden />
              <dt className="sr-only">Added by</dt>
              <dd className="truncate">
                {submitter ? `Added by ${submitter}` : "Added automatically"}
                {added ? ` · ${added}` : ""}
              </dd>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#0B4650]/40" aria-hidden />
              <dt className="sr-only">Sent for review</dt>
              <dd className="truncate">
                {sentBy || sentAt
                  ? `Sent for review${sentBy ? ` by ${sentBy}` : ""}${sentAt ? ` · ${sentAt}` : ""}`
                  : "Sent for review: unknown"}
              </dd>
            </div>
            <div className="flex min-w-0 items-center gap-1.5">
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#0B4650]/40" aria-hidden />
              <dt className="sr-only">Source</dt>
              <dd className="min-w-0 truncate">
                {sourceUrl ? (
                  <a
                    href={sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={sourceUrl}
                    className="font-semibold text-[#1F6FB2] hover:underline"
                  >
                    {urlHost(sourceUrl)}
                  </a>
                ) : (
                  "No source link"
                )}
              </dd>
            </div>
          </dl>

          {preview ? (
            <p className="line-clamp-3 whitespace-pre-line break-words text-sm leading-relaxed text-[#0B4650]/75">
              {preview}
            </p>
          ) : (
            <p className="text-sm italic text-[#0B4650]/45">No description.</p>
          )}

          {published || (rejected && (item.reviewNote || reviewer || reviewed)) ? (
            <div
              className={`rounded-2xl px-3.5 py-2.5 text-xs ${
                rejected
                  ? "bg-[#FFE4C4]/40 text-[#8C3F24]"
                  : "bg-[#A3E4D7]/25 text-[#0B4650]/75"
              }`}
            >
              <p className="font-semibold">
                {published && !reviewer && !reviewed
                  ? "Auto-approved"
                  : `${rejected ? "Rejected" : "Accepted"}${reviewer ? ` by ${reviewer}` : ""}${reviewed ? ` · ${reviewed}` : ""}`}
              </p>
              {item.reviewNote ? (
                <p className="mt-1 whitespace-pre-wrap break-words">
                  {item.reviewNote}
                </p>
              ) : null}
            </div>
          ) : null}

          {rejecting ? (
            <RejectNoteForm
              idPrefix={`review-${item.id}`}
              busy={busy}
              onCancel={onCancelReject}
              onSubmit={onReject}
            />
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
              {published ? (
                <Link
                  href={`/events/${encodeURIComponent(item.id)}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#0B4650]/70 transition-colors hover:bg-[#0B4650]/8 hover:text-[#0B4650]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  View on site
                </Link>
              ) : null}
              {pending ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onStartReject}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#B4532A] transition-colors hover:bg-[#F28F6B]/15 disabled:opacity-50"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden />
                  Reject
                </button>
              ) : null}
              <Link
                href={`/admin/listings/${encodeURIComponent(item.id)}`}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#0B4650]/70 transition-colors hover:bg-[#0B4650]/8 hover:text-[#0B4650]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden />
                Edit
              </Link>
              {pending || rejected ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onApprove}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0B4650] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#062E35] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                  {busy ? "Approving…" : rejected ? "Approve anyway" : "Approve"}
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
