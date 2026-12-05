"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Loader2,
  SkipForward,
  XCircle,
} from "lucide-react";
import { AdminErrorBanner } from "@/components/admin/AdminErrorBanner";
import { useAdminRole } from "@/components/admin/AdminRoleContext";
import {
  formatAdminDateTime,
  getListingStatusMeta,
} from "@/lib/admin/listingStatus";
import {
  describeHistoryError,
  formatBytes,
  formatRelativeTime,
  importStatusChip,
} from "@/lib/admin/importHistory";
import { adminDownloadImportCsv, adminGetImport } from "@/lib/api/adminApi";
import type { ListingImportDetail } from "@/lib/api/adminTypes";
import { ApiError } from "@/lib/api/client";
import { countryFlag, countryName } from "@/lib/countries";
import { getSupabaseAccessToken } from "@/lib/supabase/client";

type LoadError = { message: string; session: boolean; notFound: boolean };

export default function ImportHistoryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const role = useAdminRole();

  const [item, setItem] = useState<ListingImportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [actionError, setActionError] = useState<{
    message: string;
    session: boolean;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminGetImport(token, id);
      setItem(res.data);
    } catch (e) {
      const notFound = e instanceof ApiError && e.status === 404;
      setLoadError({
        ...describeHistoryError(e, "load this import"),
        notFound,
      });
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function download() {
    if (!item || downloading) return;
    setDownloading(true);
    setActionError(null);
    try {
      const token = await getSupabaseAccessToken();
      await adminDownloadImportCsv(token, item.id, item.fileName);
    } catch (e) {
      setActionError(describeHistoryError(e, "download the original CSV"));
    } finally {
      setDownloading(false);
    }
  }

  /** Current state of each still-linked listing, by id. */
  const current = useMemo(
    () => new Map((item?.listings ?? []).map((l) => [l.id, l])),
    [item],
  );
  const created = useMemo(
    () => [...(item?.result.created ?? [])].sort((a, b) => a.line - b.line),
    [item],
  );
  const skipped = useMemo(
    () => [...(item?.result.skipped ?? [])].sort((a, b) => a.line - b.line),
    [item],
  );
  const deletedCount = created.filter((c) => !current.has(c.id)).length;

  const backLink = (
    <Link
      href="/admin/listings/import/history"
      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B4650]/70 hover:text-[#0B4650]"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden />
      Back to history
    </Link>
  );

  if (loading && !item) {
    return (
      <div className="space-y-6">
        {backLink}
        <div className="space-y-3 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-[#0B4650]/8 md:p-6">
          <div className="h-6 w-1/3 animate-pulse rounded-lg bg-[#0B4650]/5" />
          <div className="h-4 w-1/2 animate-pulse rounded-lg bg-[#0B4650]/5" />
          <div className="h-8 w-2/3 animate-pulse rounded-lg bg-[#0B4650]/5" />
        </div>
        <p className="sr-only" role="status">
          Loading import…
        </p>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="space-y-6">
        {backLink}
        {loadError?.notFound ? (
          <div className="rounded-3xl bg-white px-5 py-14 text-center shadow-sm ring-1 ring-[#0B4650]/8">
            <FileSpreadsheet
              className="mx-auto h-8 w-8 text-[#0B4650]/25"
              aria-hidden
            />
            <p className="mt-3 text-sm font-semibold text-[#0B4650]/70">
              Import not found
            </p>
            <p className="mt-1 text-xs text-[#0B4650]/50">
              It may not exist, or it belongs to someone else.
            </p>
          </div>
        ) : (
          <AdminErrorBanner
            message={loadError?.message ?? "Couldn't load this import."}
            session={loadError?.session}
            action={
              loadError?.session ? null : (
                <button
                  type="button"
                  onClick={() => void load()}
                  className="underline underline-offset-2 hover:text-[#5E2814]"
                >
                  Try again
                </button>
              )
            }
          />
        )}
      </div>
    );
  }

  const chip = importStatusChip(item.status);
  const exactTime = formatAdminDateTime(item.createdAt);
  const counts = [
    {
      label: "created",
      value: item.createdCount,
      className: "bg-[#A3E4D7]/45 text-[#0B4650]",
      icon: CheckCircle2,
    },
    {
      label: "skipped",
      value: item.skippedCount,
      className: "bg-[#0B4650]/6 text-[#0B4650]/70",
      icon: SkipForward,
    },
    {
      label: "with warnings",
      value: item.warningCount,
      className: "bg-[#FFF3C9] text-[#8A6D10]",
      icon: AlertTriangle,
    },
    {
      label: item.errorCount === 1 ? "error" : "errors",
      value: item.errorCount,
      className: "bg-[#FFE4C4]/70 text-[#8C3F24]",
      icon: XCircle,
    },
    {
      label: item.duplicateCount === 1 ? "duplicate" : "duplicates",
      value: item.duplicateCount,
      className: "bg-[#E4D7F4] text-[#5E3BB4]",
      icon: Copy,
    },
  ];

  return (
    <div className="space-y-6">
      {backLink}

      {actionError ? (
        <AdminErrorBanner
          message={actionError.message}
          session={actionError.session}
          onDismiss={() => setActionError(null)}
        />
      ) : null}

      <section
        aria-labelledby="import-detail-heading"
        className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-[#0B4650]/8 md:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0B4650]/6 text-[#0B4650]/70">
              <FileSpreadsheet className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0B4650]/45">
                CSV import
              </p>
              <h1
                id="import-detail-heading"
                className="break-all font-display text-2xl font-bold text-[#0B4650]"
              >
                {item.fileName}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#0B4650]/60">
                <time dateTime={item.createdAt} title={exactTime ?? undefined}>
                  {exactTime ?? item.createdAt}
                </time>
                <span aria-hidden>·</span>
                <span>{formatRelativeTime(item.createdAt)}</span>
                {role === "admin" ? (
                  <>
                    <span aria-hidden>·</span>
                    <span>
                      by{" "}
                      {item.actor ? (
                        <span
                          className="font-semibold text-[#0B4650]"
                          title={item.actor.email}
                        >
                          {item.actor.name || item.actor.email}
                        </span>
                      ) : (
                        <span className="italic">a deleted user</span>
                      )}
                    </span>
                  </>
                ) : null}
                <span aria-hidden>·</span>
                <span>
                  {formatBytes(item.fileSize)} · {item.totalRows}{" "}
                  {item.totalRows === 1 ? "row" : "rows"}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={download}
            disabled={downloading}
            aria-busy={downloading}
            className="inline-flex items-center gap-2 rounded-full bg-[#0B4650] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#062E35] disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden />
            )}
            Download original CSV
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold ${chip.badge}`}
            title={
              item.status === "pending_review"
                ? "Rows were sent to the review queue"
                : "Rows were created as Pending drafts"
            }
          >
            <span className={`h-1.5 w-1.5 rounded-full ${chip.dot}`} aria-hidden />
            {chip.label}
          </span>
          <ul className="contents" aria-label="Counts">
            {counts.map(({ label, value, className, icon: Icon }) => (
              <li
                key={label}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${className}`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {value} {label}
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-3 text-xs text-[#0B4650]/55">
          Duplicates were{" "}
          {item.skipDuplicates ? "skipped" : "imported anyway"}.
        </p>
      </section>

      <section
        aria-labelledby="import-created-heading"
        className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-[#0B4650]/8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0B4650]/8 px-5 py-3">
          <h2
            id="import-created-heading"
            className="font-display text-lg font-bold text-[#0B4650]"
          >
            Created listings
          </h2>
          <p className="text-xs font-semibold text-[#0B4650]/55">
            {created.length} {created.length === 1 ? "listing" : "listings"}
            {deletedCount > 0 ? ` · ${deletedCount} deleted since` : ""}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <caption className="sr-only">
              Listings created by this import, with their current status
            </caption>
            <thead>
              <tr className="border-b border-[#0B4650]/8 bg-[#F9F8F6]/70 text-[11px] font-bold uppercase tracking-wider text-[#0B4650]/50">
                <th scope="col" className="w-20 px-5 py-3.5">Line</th>
                <th scope="col" className="px-5 py-3.5">Title</th>
                <th scope="col" className="px-5 py-3.5">Status</th>
                <th scope="col" className="px-5 py-3.5">Country</th>
              </tr>
            </thead>
            <tbody>
              {created.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-10 text-center text-sm font-semibold text-[#0B4650]/60"
                  >
                    No listings were created.
                  </td>
                </tr>
              ) : null}
              {created.map((c) => {
                const live = current.get(c.id);
                const meta = live ? getListingStatusMeta(live.status) : null;
                return (
                  <tr
                    key={c.id}
                    className="border-b border-[#0B4650]/5 align-top last:border-0"
                  >
                    <td className="px-5 py-3 font-mono text-xs text-[#0B4650]/55">
                      {c.line}
                    </td>
                    <td className="max-w-[380px] px-5 py-3">
                      {live ? (
                        <Link
                          href={`/admin/listings/${encodeURIComponent(c.id)}`}
                          className="font-semibold text-[#0B4650] underline-offset-2 hover:underline"
                        >
                          {live.title || c.title}
                        </Link>
                      ) : (
                        <span className="text-[#0B4650]/50">
                          <span className="line-through decoration-[#0B4650]/30">
                            {c.title}
                          </span>{" "}
                          <span className="ml-1 inline-flex rounded-full bg-[#0B4650]/6 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0B4650]/50">
                            Deleted
                          </span>
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      {meta ? (
                        <span
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${meta.badge}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${meta.dot}`}
                            aria-hidden
                          />
                          {meta.label}
                        </span>
                      ) : (
                        <span className="text-xs text-[#0B4650]/40">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-[#0B4650]/80">
                      {!live ? (
                        <span className="text-xs text-[#0B4650]/40">—</span>
                      ) : live.country ? (
                        <span title={countryName(live.country)}>
                          <span aria-hidden>{countryFlag(live.country)}</span>{" "}
                          {countryName(live.country)}
                        </span>
                      ) : (
                        <span>
                          <span aria-hidden>🌐</span> Online
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-labelledby="import-skipped-heading"
        className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-[#0B4650]/8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0B4650]/8 px-5 py-3">
          <h2
            id="import-skipped-heading"
            className="font-display text-lg font-bold text-[#0B4650]"
          >
            Skipped rows
          </h2>
          <p className="text-xs font-semibold text-[#0B4650]/55">
            {skipped.length} {skipped.length === 1 ? "row" : "rows"}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <caption className="sr-only">
              Rows from the file that were not imported, with the reason
            </caption>
            <thead>
              <tr className="border-b border-[#0B4650]/8 bg-[#F9F8F6]/70 text-[11px] font-bold uppercase tracking-wider text-[#0B4650]/50">
                <th scope="col" className="w-20 px-5 py-3.5">Line</th>
                <th scope="col" className="px-5 py-3.5">Reason</th>
              </tr>
            </thead>
            <tbody>
              {skipped.length === 0 ? (
                <tr>
                  <td
                    colSpan={2}
                    className="px-5 py-10 text-center text-sm font-semibold text-[#0B4650]/60"
                  >
                    No rows were skipped.
                  </td>
                </tr>
              ) : null}
              {skipped.map((s, i) => (
                <tr
                  key={`${s.line}-${i}`}
                  className="border-b border-[#0B4650]/5 align-top last:border-0"
                >
                  <td className="px-5 py-3 font-mono text-xs text-[#0B4650]/55">
                    {s.line}
                  </td>
                  <td className="px-5 py-3 text-[#0B4650]/75">{s.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
