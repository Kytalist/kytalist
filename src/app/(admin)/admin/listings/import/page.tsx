"use client";

import Link from "next/link";
import { useId, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  History,
  Loader2,
  RotateCcw,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { Switch } from "@/components/admin/Switch";
import { notifyReviewCountChanged } from "@/components/admin/usePendingReviewCount";
import {
  adminDownloadImportTemplate,
  adminImportCommit,
  adminImportPreview,
} from "@/lib/api/adminApi";
import type {
  ImportCommitResult,
  ImportCommitStatus,
  ImportPreviewResult,
  ImportPreviewRow,
  ImportRowStatus,
} from "@/lib/api/adminTypes";
import { ApiError } from "@/lib/api/client";
import { countryFlag, countryName } from "@/lib/countries";
import { getSupabaseAccessToken } from "@/lib/supabase/client";
import { useAdminRole } from "@/components/admin/AdminRoleContext";

/** Matches the API's per-file limit. */
const MAX_BYTES = 2 * 1024 * 1024;

const categoryTint: Record<string, string> = {
  academic: "bg-[#D6ECFB] text-[#1F6FB2]",
  professional: "bg-[#E4D7F4] text-[#5E3BB4]",
  competition: "bg-[#FFF3C9] text-[#B08D1A]",
  opportunity: "bg-[#A3E4D7]/50 text-[#0B4650]",
};

const rowStatusMeta: Record<
  ImportRowStatus,
  { label: string; icon: typeof CheckCircle2; className: string }
> = {
  ok: { label: "Ready", icon: CheckCircle2, className: "text-[#0B8A6B]" },
  warning: {
    label: "Warning",
    icon: AlertTriangle,
    className: "text-[#B08D1A]",
  },
  error: { label: "Error", icon: XCircle, className: "text-[#B4532A]" },
  duplicate: { label: "Duplicate", icon: Copy, className: "text-[#5E3BB4]" },
};

const statusOptions: {
  value: ImportCommitStatus;
  label: string;
  description: string;
}[] = [
  {
    value: "draft",
    label: "Create as Draft",
    description: "Saved as Pending. Nothing goes live until someone publishes it.",
  },
  {
    value: "pending_review",
    label: "Send to review queue",
    description: "Listed under In review for an admin to approve.",
  },
];

type Step = "upload" | "preview" | "result";

type PickedFile = { name: string; size: number };

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Imported dates are stored as UTC midnight; render them in UTC. */
function formatUtcDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDates(row: ImportPreviewRow): string {
  const l = row.listing;
  if (!l) return "—";
  const start = formatUtcDate(l.eventStartAt);
  const end = formatUtcDate(l.eventEndAt);
  const parts: string[] = [];
  if (start && end && start !== end) parts.push(`${start} – ${end}`);
  else if (start || end) parts.push((start ?? end) as string);
  const deadline = formatUtcDate(l.deadlineAt) ?? l.deadline;
  if (deadline) parts.push(`Deadline: ${deadline}`);
  return parts.length ? parts.join(" · ") : "—";
}

function capitalize(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/** Human-readable message for any error thrown by the import calls. */
function describeError(e: unknown, action: string): {
  message: string;
  session: boolean;
} {
  if (e instanceof ApiError) {
    if (e.status === 401) {
      return {
        message: "Your session has expired. Sign in again to continue.",
        session: true,
      };
    }
    if (e.status === 403) {
      return {
        message: "Your account isn't allowed to import listings.",
        session: false,
      };
    }
    if (e.status === 413) {
      return {
        message: "The file is too large for the server. Keep it under 2 MB.",
        session: false,
      };
    }
    if (e.status === 429) {
      return {
        message: "Too many requests. Wait a moment and try again.",
        session: false,
      };
    }
    if (e.status === 404) {
      return {
        message: `Couldn't ${action}: the import service isn't available on the server yet.`,
        session: false,
      };
    }
    if (e.status >= 500) {
      return {
        message: `Couldn't ${action}: the server had a problem (${e.status}). Try again.`,
        session: false,
      };
    }
    return { message: `Couldn't ${action}: ${e.message}`, session: false };
  }
  if (e instanceof TypeError) {
    return {
      message: `Couldn't ${action}: the server can't be reached. Check your connection and try again.`,
      session: false,
    };
  }
  return { message: `Couldn't ${action}. Try again.`, session: false };
}

function ErrorBanner({
  message,
  session,
  onDismiss,
}: {
  message: string;
  session: boolean;
  onDismiss: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-2xl bg-[#FFE4C4]/70 px-4 py-3 text-sm font-semibold text-[#8C3F24]"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 break-words">
        {message}
        {session ? (
          <>
            {" "}
            <Link
              href="/admin/login"
              className="underline underline-offset-2 hover:text-[#5E2814]"
            >
              Sign in
            </Link>
          </>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="rounded-full p-0.5 text-[#8C3F24]/70 transition-colors hover:text-[#8C3F24]"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

function StepIndicator({ step }: { step: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: "upload", label: "Upload" },
    { key: "preview", label: "Preview" },
    { key: "result", label: "Result" },
  ];
  const current = steps.findIndex((s) => s.key === step);
  return (
    <ol className="flex flex-wrap items-center gap-2 text-xs font-bold">
      {steps.map((s, i) => {
        const active = i === current;
        const done = i < current;
        return (
          <li
            key={s.key}
            aria-current={active ? "step" : undefined}
            className="flex items-center gap-2"
          >
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 ${
                active
                  ? "bg-[#0B4650] text-white"
                  : done
                    ? "bg-[#A3E4D7]/50 text-[#0B4650]"
                    : "bg-[#0B4650]/5 text-[#0B4650]/50"
              }`}
            >
              <span aria-hidden>{i + 1}.</span>
              {s.label}
            </span>
            {i < steps.length - 1 ? (
              <span aria-hidden className="h-px w-4 bg-[#0B4650]/15" />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

export default function ImportListingsPage() {
  const inputId = useId();
  const hintId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<PickedFile | null>(null);
  const [csv, setCsv] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [checking, setChecking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<{
    message: string;
    session: boolean;
  } | null>(null);

  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [problemsOnly, setProblemsOnly] = useState(false);
  const [status, setStatus] = useState<ImportCommitStatus>("draft");
  // Staff may only create drafts (same rule as the admin create endpoint,
  // which returns 403 FORBIDDEN_STATUS otherwise), so they only see Draft.
  const role = useAdminRole();
  const allowedStatusOptions =
    role === "staff"
      ? statusOptions.filter((opt) => opt.value === "draft")
      : statusOptions;
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [committing, setCommitting] = useState(false);

  const [result, setResult] = useState<ImportCommitResult | null>(null);

  const importCount = useMemo(() => {
    if (!preview) return 0;
    return preview.rows.filter(
      (r) =>
        r.status === "ok" ||
        r.status === "warning" ||
        (r.status === "duplicate" && !skipDuplicates),
    ).length;
  }, [preview, skipDuplicates]);

  const visibleRows = useMemo(() => {
    if (!preview) return [];
    return problemsOnly
      ? preview.rows.filter((r) => r.status !== "ok")
      : preview.rows;
  }, [preview, problemsOnly]);

  function reset() {
    setStep("upload");
    setFile(null);
    setCsv(null);
    setPreview(null);
    setResult(null);
    setError(null);
    setProblemsOnly(false);
    setChecking(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function runPreview(text: string) {
    setChecking(true);
    setError(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminImportPreview(token, text);
      setPreview(res.data);
      setProblemsOnly(false);
      setStep("preview");
    } catch (e) {
      setError(describeError(e, "check the file"));
    } finally {
      setChecking(false);
    }
  }

  async function handleFile(picked: File | undefined | null) {
    if (!picked || checking) return;
    setError(null);
    if (!/\.csv$/i.test(picked.name)) {
      setError({
        message: `"${picked.name}" isn't a CSV file. Choose a file ending in .csv.`,
        session: false,
      });
      return;
    }
    if (picked.size > MAX_BYTES) {
      setError({
        message: `"${picked.name}" is ${formatBytes(picked.size)}. The limit is 2 MB (up to 500 rows); split it into smaller files.`,
        session: false,
      });
      return;
    }
    if (picked.size === 0) {
      setError({
        message: `"${picked.name}" is empty.`,
        session: false,
      });
      return;
    }
    let text: string;
    try {
      text = await picked.text();
    } catch {
      setError({
        message: `"${picked.name}" couldn't be read. Make sure it's a UTF-8 CSV file.`,
        session: false,
      });
      return;
    }
    setFile({ name: picked.name, size: picked.size });
    setCsv(text);
    await runPreview(text);
  }

  async function downloadTemplate() {
    setDownloading(true);
    setError(null);
    try {
      const token = await getSupabaseAccessToken();
      await adminDownloadImportTemplate(token);
    } catch (e) {
      setError(describeError(e, "download the template"));
    } finally {
      setDownloading(false);
    }
  }

  async function commit() {
    if (!csv || importCount === 0 || committing) return;
    setCommitting(true);
    setError(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminImportCommit(token, {
        csv,
        status,
        skipDuplicates,
        ...(file?.name ? { fileName: file.name } : {}),
      });
      setResult(res.data);
      setStep("result");
      if (status === "pending_review" && res.data.created.length > 0) {
        notifyReviewCountChanged();
      }
    } catch (e) {
      setError(describeError(e, "import the listings"));
    } finally {
      setCommitting(false);
    }
  }

  function openPicker() {
    if (!checking) fileInputRef.current?.click();
  }

  const summary = preview?.summary;
  const chips = summary
    ? [
        {
          label: "ready",
          value: summary.ok,
          className: "bg-[#A3E4D7]/45 text-[#0B4650]",
          icon: CheckCircle2,
        },
        {
          label: "with warnings",
          value: summary.warning,
          className: "bg-[#FFF3C9] text-[#8A6D10]",
          icon: AlertTriangle,
        },
        {
          label: summary.error === 1 ? "error" : "errors",
          value: summary.error,
          className: "bg-[#FFE4C4]/70 text-[#8C3F24]",
          icon: XCircle,
        },
        {
          label: summary.duplicate === 1 ? "duplicate" : "duplicates",
          value: summary.duplicate,
          className: "bg-[#E4D7F4] text-[#5E3BB4]",
          icon: Copy,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4650]/45">
            Content
          </p>
          <h1 className="font-display text-2xl font-bold text-[#0B4650]">
            Import listings from CSV
          </h1>
          <p className="mt-1 max-w-xl text-sm text-[#0B4650]/65">
            Upload a spreadsheet, check every row, then create the listings in
            one go.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Link
            href="/admin/listings/import/history"
            className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#0B4650] shadow-sm ring-1 ring-[#0B4650]/12 transition-colors hover:bg-[#F9F8F6]"
          >
            <History className="h-4 w-4" aria-hidden />
            History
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

      <StepIndicator step={step} />

      {error ? (
        <ErrorBanner
          message={error.message}
          session={error.session}
          onDismiss={() => setError(null)}
        />
      ) : null}

      {step === "upload" ? (
        <section
          aria-labelledby="import-upload-heading"
          className="space-y-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-[#0B4650]/8 md:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2
                id="import-upload-heading"
                className="font-display text-lg font-bold text-[#0B4650]"
              >
                Choose a CSV file
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-[#0B4650]/65">
                Required columns: <code>title</code>, <code>org</code>,{" "}
                <code>location</code>, <code>category</code>. Start from the
                template to get every supported column.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadTemplate}
              disabled={downloading}
              className="inline-flex items-center gap-2 rounded-full bg-[#0B4650]/8 px-4 py-2 text-xs font-semibold text-[#0B4650] transition-colors hover:bg-[#0B4650]/12 disabled:opacity-60"
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden />
              )}
              Download template
            </button>
          </div>

          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              void handleFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <div
            role="button"
            tabIndex={checking ? -1 : 0}
            aria-disabled={checking}
            aria-label="Choose a CSV file to import, or drop one here"
            aria-describedby={hintId}
            onClick={openPicker}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openPicker();
              }
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              if (!checking) setDragging(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = checking ? "none" : "copy";
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setDragging(false);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleFile(e.dataTransfer.files?.[0]);
            }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed px-6 py-12 text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B4650]/30 ${
              dragging
                ? "border-[#0B4650]/50 bg-[#A3E4D7]/20"
                : "border-[#0B4650]/15 bg-[#F9F8F6] hover:border-[#0B4650]/30"
            } ${checking ? "cursor-wait opacity-80" : ""}`}
          >
            {checking ? (
              <Loader2
                className="h-8 w-8 animate-spin text-[#0B4650]/50"
                aria-hidden
              />
            ) : (
              <Upload className="h-8 w-8 text-[#0B4650]/35" aria-hidden />
            )}
            <div>
              <p className="text-sm font-semibold text-[#0B4650]">
                {checking
                  ? "Checking your file…"
                  : dragging
                    ? "Drop the file to upload"
                    : "Drag a CSV file here, or click to choose one"}
              </p>
              <p id={hintId} className="mt-1 text-xs text-[#0B4650]/55">
                .csv only, UTF-8, up to 2 MB and 500 rows.
              </p>
            </div>
          </div>

          {file ? (
            <div
              role="status"
              className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#F9F8F6] px-4 py-3 ring-1 ring-[#0B4650]/8"
            >
              <FileSpreadsheet
                className="h-5 w-5 shrink-0 text-[#0B4650]/60"
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#0B4650]">
                  {file.name}
                </p>
                <p className="text-xs text-[#0B4650]/55">
                  {formatBytes(file.size)}
                  {checking ? " · Checking…" : ""}
                </p>
              </div>
              {!checking && csv ? (
                <button
                  type="button"
                  onClick={() => void runPreview(csv)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0B4650] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#062E35]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  Try again
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {step === "preview" && preview ? (
        <section aria-labelledby="import-preview-heading" className="space-y-4">
          <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-[#0B4650]/8 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="import-preview-heading"
                  className="font-display text-lg font-bold text-[#0B4650]"
                >
                  Preview
                </h2>
                {file ? (
                  <p className="mt-0.5 truncate text-sm text-[#0B4650]/60">
                    {file.name} · {formatBytes(file.size)} ·{" "}
                    {preview.summary.total}{" "}
                    {preview.summary.total === 1 ? "row" : "rows"}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={reset}
                disabled={committing}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0B4650]/8 px-4 py-2 text-xs font-semibold text-[#0B4650] transition-colors hover:bg-[#0B4650]/12 disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden />
                Choose a different file
              </button>
            </div>

            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Summary">
              {chips.map(({ label, value, className, icon: Icon }) => (
                <li
                  key={label}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${className}`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {value} {label}
                </li>
              ))}
            </ul>

            {preview.ignoredColumns.length > 0 ? (
              <p className="mt-3 text-xs text-[#0B4650]/60">
                Ignored unknown{" "}
                {preview.ignoredColumns.length === 1 ? "column" : "columns"}:{" "}
                {preview.ignoredColumns.map((c, i) => (
                  <span key={c}>
                    {i > 0 ? ", " : ""}
                    <code className="rounded bg-[#0B4650]/5 px-1">{c}</code>
                  </span>
                ))}
              </p>
            ) : null}
          </div>

          <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-[#0B4650]/8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0B4650]/8 px-5 py-3">
              <div
                role="group"
                aria-label="Rows to show"
                className="flex items-center gap-1 rounded-full bg-[#F9F8F6] p-1 ring-1 ring-[#0B4650]/10"
              >
                {[
                  { value: false, label: "All" },
                  { value: true, label: "Problems only" },
                ].map((f) => {
                  const active = problemsOnly === f.value;
                  return (
                    <button
                      key={f.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setProblemsOnly(f.value)}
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
              <p className="text-xs font-semibold text-[#0B4650]/55">
                Showing {visibleRows.length} of {preview.rows.length}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-left text-sm">
                <caption className="sr-only">
                  Rows in the uploaded CSV file, with their validation status
                </caption>
                <thead>
                  <tr className="border-b border-[#0B4650]/8 bg-[#F9F8F6]/70 text-[11px] font-bold uppercase tracking-wider text-[#0B4650]/50">
                    <th scope="col" className="px-5 py-3.5">Line</th>
                    <th scope="col" className="px-5 py-3.5">Status</th>
                    <th scope="col" className="px-5 py-3.5">Title</th>
                    <th scope="col" className="px-5 py-3.5">Organisation</th>
                    <th scope="col" className="px-5 py-3.5">Country</th>
                    <th scope="col" className="px-5 py-3.5">Dates</th>
                    <th scope="col" className="px-5 py-3.5">Category</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-12 text-center text-sm font-semibold text-[#0B4650]/60"
                      >
                        {problemsOnly
                          ? "No problems found. Every row is ready to import."
                          : "The file has no data rows."}
                      </td>
                    </tr>
                  ) : null}
                  {visibleRows.map((row) => (
                    <PreviewRow key={row.line} row={row} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-5 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-[#0B4650]/8 md:p-6">
            <fieldset>
              <legend className="text-sm font-bold text-[#0B4650]">
                Status for new listings
              </legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {allowedStatusOptions.map((opt) => {
                  const checked = status === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`flex cursor-pointer items-start gap-3 rounded-2xl px-4 py-3 ring-1 transition-colors focus-within:ring-2 focus-within:ring-[#0B4650]/35 ${
                        checked
                          ? "bg-[#A3E4D7]/20 ring-[#0B4650]/30"
                          : "bg-[#F9F8F6] ring-[#0B4650]/10 hover:bg-white"
                      }`}
                    >
                      <input
                        type="radio"
                        name="import-status"
                        value={opt.value}
                        checked={checked}
                        disabled={committing}
                        onChange={() => setStatus(opt.value)}
                        className="mt-1 h-4 w-4 accent-[#0B4650]"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[#0B4650]">
                          {opt.label}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-[#0B4650]/55">
                          {opt.description}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <Switch
              checked={skipDuplicates}
              onChange={setSkipDuplicates}
              disabled={committing}
              label="Skip duplicates"
              description={
                preview.summary.duplicate > 0
                  ? `${preview.summary.duplicate} ${
                      preview.summary.duplicate === 1 ? "row matches" : "rows match"
                    } an existing listing or an earlier row. Turn this off to import them anyway.`
                  : "Rows that match an existing listing (same link, or same title and start date) are left out."
              }
            />

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#0B4650]/8 pt-5">
              {preview.summary.error > 0 ? (
                <p className="mr-auto text-xs font-semibold text-[#8C3F24]">
                  {preview.summary.error}{" "}
                  {preview.summary.error === 1 ? "row has" : "rows have"} errors
                  and will be skipped.
                </p>
              ) : null}
              <button
                type="button"
                onClick={commit}
                disabled={importCount === 0 || committing}
                aria-busy={committing}
                className="inline-flex items-center gap-2 rounded-full bg-[#0B4650] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#062E35] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {committing ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Upload className="h-4 w-4" aria-hidden />
                )}
                {committing
                  ? `Importing ${importCount} ${importCount === 1 ? "listing" : "listings"}…`
                  : `Import ${importCount} ${importCount === 1 ? "listing" : "listings"}`}
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {step === "result" && result ? (
        <section
          aria-labelledby="import-result-heading"
          className="space-y-5 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-[#0B4650]/8 md:p-6"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#A3E4D7]/50 text-[#0B4650]">
              <CheckCircle2 className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h2
                id="import-result-heading"
                className="font-display text-lg font-bold text-[#0B4650]"
              >
                Created {result.created.length}{" "}
                {result.created.length === 1 ? "listing" : "listings"}, skipped{" "}
                {result.skipped.length}
              </h2>
              <p className="mt-0.5 text-sm text-[#0B4650]/60">
                {status === "draft"
                  ? "New listings are saved as Pending drafts."
                  : "New listings are waiting in the review queue."}
              </p>
            </div>
          </div>

          {result.created.length > 0 ? (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B4650]/50">
                Created
              </h3>
              <ul className="mt-2 divide-y divide-[#0B4650]/5 rounded-2xl ring-1 ring-[#0B4650]/8">
                {result.created.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm"
                  >
                    <span className="w-16 shrink-0 text-xs font-semibold text-[#0B4650]/45">
                      Line {c.line}
                    </span>
                    <Link
                      href={`/admin/listings/${encodeURIComponent(c.id)}`}
                      className="min-w-0 truncate font-semibold text-[#0B4650] underline-offset-2 hover:underline"
                    >
                      {c.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {result.skipped.length > 0 ? (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B4650]/50">
                Skipped
              </h3>
              <ul className="mt-2 divide-y divide-[#0B4650]/5 rounded-2xl ring-1 ring-[#0B4650]/8">
                {result.skipped.map((s) => (
                  <li
                    key={`${s.line}-${s.reason}`}
                    className="flex items-start gap-3 px-4 py-2.5 text-sm"
                  >
                    <span className="w-16 shrink-0 text-xs font-semibold text-[#0B4650]/45">
                      Line {s.line}
                    </span>
                    <span className="min-w-0 text-[#0B4650]/75">
                      {s.reason}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#0B4650]/8 pt-5">
            {result.importId ? (
              <Link
                href={`/admin/listings/import/history/${encodeURIComponent(result.importId)}`}
                className="mr-auto inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B4650]/70 underline-offset-2 hover:text-[#0B4650] hover:underline"
              >
                <History className="h-4 w-4" aria-hidden />
                View this import in history
              </Link>
            ) : null}
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0B4650]/8 px-4 py-2.5 text-sm font-semibold text-[#0B4650] transition-colors hover:bg-[#0B4650]/12"
            >
              <Upload className="h-4 w-4" aria-hidden />
              Import another file
            </button>
            <Link
              href={`/admin/listings?status=${status}`}
              className="inline-flex items-center gap-2 rounded-full bg-[#0B4650] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#062E35]"
            >
              View in listings
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function PreviewRow({ row }: { row: ImportPreviewRow }) {
  const meta = rowStatusMeta[row.status];
  const Icon = meta.icon;
  const l = row.listing;
  const hasNotes =
    row.errors.length > 0 || row.warnings.length > 0 || !!row.duplicateOf;
  const rowTint =
    row.status === "error"
      ? "bg-[#FFE4C4]/20"
      : row.status === "duplicate"
        ? "bg-[#E4D7F4]/15"
        : "";
  return (
    <>
      <tr
        className={`${hasNotes ? "" : "border-b border-[#0B4650]/5"} align-top ${rowTint}`}
      >
        <td className="px-5 py-3 font-mono text-xs text-[#0B4650]/55">
          {row.line}
        </td>
        <td className="px-5 py-3">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-bold ${meta.className}`}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {meta.label}
          </span>
        </td>
        <td className="max-w-[280px] px-5 py-3">
          {l ? (
            <>
              <p className="font-semibold text-[#0B4650]">{l.title}</p>
              <p className="mt-0.5 text-xs text-[#0B4650]/55">{l.location}</p>
            </>
          ) : row.raw?.title ? (
            <>
              <p className="font-semibold text-[#0B4650]/70">{row.raw.title}</p>
              <p className="mt-0.5 text-xs italic text-[#0B4650]/50">
                Can&apos;t be imported
                {row.raw.location ? ` · ${row.raw.location}` : ""}
              </p>
            </>
          ) : (
            <span className="text-xs italic text-[#0B4650]/50">
              Can&apos;t be imported
            </span>
          )}
        </td>
        <td className="max-w-[200px] px-5 py-3 text-[#0B4650]/80">
          {l?.org ?? row.raw?.org ?? "—"}
        </td>
        <td className="whitespace-nowrap px-5 py-3 text-[#0B4650]/80">
          {!l ? (
            "—"
          ) : l.country ? (
            <span>
              <span aria-hidden>{countryFlag(l.country)}</span>{" "}
              {countryName(l.country)}
            </span>
          ) : (
            <span>
              <span aria-hidden>🌐</span> Online
            </span>
          )}
        </td>
        <td className="px-5 py-3 text-xs text-[#0B4650]/70">
          {formatDates(row)}
        </td>
        <td className="px-5 py-3">
          {l ? (
            <span
              className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${
                categoryTint[l.category] ?? "bg-[#0B4650]/5 text-[#0B4650]"
              }`}
            >
              {capitalize(l.category)}
            </span>
          ) : (
            "—"
          )}
        </td>
      </tr>
      {hasNotes ? (
        <tr className={`border-b border-[#0B4650]/5 ${rowTint}`}>
          <td />
          <td colSpan={6} className="px-5 pb-3 pt-0">
            <ul className="space-y-1 text-xs">
              {row.errors.map((msg, i) => (
                <li
                  key={`e-${i}`}
                  className="flex items-start gap-1.5 font-semibold text-[#8C3F24]"
                >
                  <XCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span>
                    <span className="sr-only">Error: </span>
                    {msg}
                  </span>
                </li>
              ))}
              {row.duplicateOf ? (
                <li className="flex items-start gap-1.5 font-semibold text-[#5E3BB4]">
                  <Copy className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span>
                    Duplicate of{" "}
                    {row.duplicateOf.id ? (
                      <Link
                        href={`/admin/listings/${encodeURIComponent(row.duplicateOf.id)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-2"
                      >
                        {row.duplicateOf.title}
                      </Link>
                    ) : (
                      <>
                        {row.duplicateOf.line
                          ? `line ${row.duplicateOf.line} in this file`
                          : "an earlier row in this file"}
                        {row.duplicateOf.title ? ` (${row.duplicateOf.title})` : ""}
                      </>
                    )}
                  </span>
                </li>
              ) : null}
              {row.warnings.map((msg, i) => (
                <li
                  key={`w-${i}`}
                  className="flex items-start gap-1.5 text-[#8A6D10]"
                >
                  <AlertTriangle
                    className="mt-px h-3.5 w-3.5 shrink-0"
                    aria-hidden
                  />
                  <span>
                    <span className="sr-only">Warning: </span>
                    {msg}
                  </span>
                </li>
              ))}
            </ul>
          </td>
        </tr>
      ) : null}
    </>
  );
}
