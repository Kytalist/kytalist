"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  History,
  Upload,
  XCircle,
} from "lucide-react";
import { AdminErrorBanner } from "@/components/admin/AdminErrorBanner";
import { useAdminRole } from "@/components/admin/AdminRoleContext";
import { formatAdminDateTime } from "@/lib/admin/listingStatus";
import {
  describeHistoryError,
  formatBytes,
  formatRelativeTime,
  importStatusChip,
} from "@/lib/admin/importHistory";
import { adminListImports } from "@/lib/api/adminApi";
import type { ListingImportSummary } from "@/lib/api/adminTypes";
import { getSupabaseAccessToken } from "@/lib/supabase/client";

const limit = 20;

export default function ImportHistoryPage() {
  const router = useRouter();
  const role = useAdminRole();
  const showActor = role === "admin";
  const columnCount = showActor ? 6 : 5;

  const [items, setItems] = useState<ListingImportSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{
    message: string;
    session: boolean;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminListImports(token, { limit, offset });
      setItems(res.data);
      setTotal(res.meta.total);
    } catch (e) {
      setError(describeHistoryError(e, "load the import history"));
    } finally {
      setLoading(false);
    }
  }, [offset]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4650]/45">
            Content
          </p>
          <h1 className="font-display text-2xl font-bold text-[#0B4650]">
            Import history
          </h1>
          <p className="mt-1 max-w-xl text-sm text-[#0B4650]/65">
            {showActor
              ? "Every CSV import, newest first, with what it created and skipped."
              : "Your CSV imports, newest first, with what they created and skipped."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Link
            href="/admin/listings/import"
            className="inline-flex items-center gap-2 rounded-full bg-[#0B4650] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#062E35]"
          >
            <Upload className="h-4 w-4" aria-hidden />
            Import CSV
          </Link>
          <Link
            href="/admin/listings"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B4650]/70 hover:text-[#0B4650]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to list
          </Link>
        </div>
      </div>

      {error ? (
        <AdminErrorBanner
          message={error.message}
          session={error.session}
          onDismiss={() => setError(null)}
          action={
            error.session ? null : (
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
      ) : null}

      <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-[#0B4650]/8">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <caption className="sr-only">CSV imports, newest first</caption>
            <thead>
              <tr className="border-b border-[#0B4650]/8 bg-[#F9F8F6]/70 text-[11px] font-bold uppercase tracking-wider text-[#0B4650]/50">
                <th scope="col" className="px-5 py-3.5">Date</th>
                <th scope="col" className="px-5 py-3.5">File</th>
                {showActor ? (
                  <th scope="col" className="px-5 py-3.5">Imported by</th>
                ) : null}
                <th scope="col" className="px-5 py-3.5">Status</th>
                <th scope="col" className="px-5 py-3.5">Rows</th>
                <th scope="col" className="px-5 py-3.5">
                  <span className="sr-only">Details</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <tr
                      key={`skeleton-${i}`}
                      className="border-b border-[#0B4650]/5"
                    >
                      <td colSpan={columnCount} className="px-5 py-3">
                        <div className="h-10 animate-pulse rounded-xl bg-[#0B4650]/5" />
                      </td>
                    </tr>
                  ))
                : null}

              {!loading && !error && items.length === 0 ? (
                <tr>
                  <td colSpan={columnCount} className="px-5 py-14 text-center">
                    <History
                      className="mx-auto h-8 w-8 text-[#0B4650]/25"
                      aria-hidden
                    />
                    <p className="mt-3 text-sm font-semibold text-[#0B4650]/70">
                      No imports yet
                    </p>
                    <p className="mt-1 text-xs text-[#0B4650]/50">
                      Imports show up here once listings are created from a
                      CSV file.
                    </p>
                    <Link
                      href="/admin/listings/import"
                      className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#0B4650] px-4 py-2 text-xs font-semibold text-white"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden />
                      Import CSV
                    </Link>
                  </td>
                </tr>
              ) : null}

              {!loading
                ? items.map((row) => {
                    const href = `/admin/listings/import/history/${encodeURIComponent(row.id)}`;
                    const chip = importStatusChip(row.status);
                    return (
                      <tr
                        key={row.id}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest("a, button"))
                            return;
                          if (window.getSelection()?.toString()) return;
                          router.push(href);
                        }}
                        className="cursor-pointer border-b border-[#0B4650]/5 align-top transition-colors last:border-0 hover:bg-[#F9F8F6]/60"
                      >
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <time
                            dateTime={row.createdAt}
                            title={formatAdminDateTime(row.createdAt) ?? undefined}
                            className="text-sm font-semibold text-[#0B4650]"
                          >
                            {formatRelativeTime(row.createdAt)}
                          </time>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-start gap-2.5">
                            <FileSpreadsheet
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#0B4650]/45"
                              aria-hidden
                            />
                            <div className="min-w-0">
                              <Link
                                href={href}
                                className="block max-w-[280px] truncate font-semibold text-[#0B4650] hover:underline"
                                title={row.fileName}
                              >
                                {row.fileName}
                              </Link>
                              <p className="text-xs text-[#0B4650]/55">
                                {formatBytes(row.fileSize)} · {row.totalRows}{" "}
                                {row.totalRows === 1 ? "row" : "rows"}
                              </p>
                            </div>
                          </div>
                        </td>
                        {showActor ? (
                          <td className="px-5 py-3.5">
                            {row.actor ? (
                              <div className="min-w-0">
                                <p className="max-w-[200px] truncate font-semibold text-[#0B4650]">
                                  {row.actor.name || row.actor.email}
                                </p>
                                {row.actor.name ? (
                                  <p className="max-w-[200px] truncate text-xs text-[#0B4650]/55">
                                    {row.actor.email}
                                  </p>
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-xs italic text-[#0B4650]/50">
                                Deleted user
                              </span>
                            )}
                          </td>
                        ) : null}
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${chip.badge}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${chip.dot}`}
                              aria-hidden
                            />
                            {chip.label}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="whitespace-nowrap text-sm font-semibold text-[#0B4650]">
                            {row.createdCount} created
                            <span className="font-medium text-[#0B4650]/55">
                              {" "}
                              · {row.skippedCount} skipped
                            </span>
                          </p>
                          <SmallCounts row={row} />
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Link
                            href={href}
                            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-[#0B4650]/70 transition-colors hover:bg-[#0B4650]/8 hover:text-[#0B4650]"
                          >
                            Details
                            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                : null}
            </tbody>
          </table>
        </div>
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

function SmallCounts({ row }: { row: ListingImportSummary }) {
  const parts = [
    {
      key: "warning",
      value: row.warningCount,
      label: row.warningCount === 1 ? "warning" : "warnings",
      icon: AlertTriangle,
      className: "text-[#8A6D10]",
    },
    {
      key: "error",
      value: row.errorCount,
      label: row.errorCount === 1 ? "error" : "errors",
      icon: XCircle,
      className: "text-[#8C3F24]",
    },
    {
      key: "duplicate",
      value: row.duplicateCount,
      label: row.duplicateCount === 1 ? "duplicate" : "duplicates",
      icon: Copy,
      className: "text-[#5E3BB4]",
    },
  ].filter((p) => p.value > 0);
  if (parts.length === 0) return null;
  return (
    <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-semibold">
      {parts.map(({ key, value, label, icon: Icon, className }) => (
        <span key={key} className={`inline-flex items-center gap-1 ${className}`}>
          <Icon className="h-3 w-3" aria-hidden />
          {value} {label}
        </span>
      ))}
    </p>
  );
}
