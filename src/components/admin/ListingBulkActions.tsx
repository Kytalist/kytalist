"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type {
  AdminListing,
  BulkListingFailure,
} from "@/lib/api/adminTypes";

/** Listings that can go through send-for-review (Pending or Rejected). */
export function canSendForReview(row: Pick<AdminListing, "status">): boolean {
  return row.status === "draft" || row.status === "rejected";
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/* ---------- Checkbox with an indeterminate state ---------- */

export function SelectCheckbox({
  checked,
  indeterminate = false,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    // The label pads the hit area so a near-miss doesn't open the row.
    <label className="-m-2 inline-flex cursor-pointer items-center justify-center p-2 has-[:disabled]:cursor-not-allowed">
      <input
        ref={ref}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={label}
        aria-checked={indeterminate ? "mixed" : checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 cursor-pointer rounded border-[#0B4650]/30 accent-[#0B4650] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B4650] disabled:cursor-not-allowed disabled:opacity-40"
      />
    </label>
  );
}

/* ---------- Sticky action bar ---------- */

export function BulkActionBar({
  selected,
  busy,
  onClear,
  onSendForReview,
  onDelete,
}: {
  selected: AdminListing[];
  busy: "delete" | "review" | null;
  onClear: () => void;
  onSendForReview: () => void;
  onDelete: () => void;
}) {
  const eligible = selected.filter(canSendForReview).length;
  const reviewHint =
    eligible === 0
      ? "Only Pending or Rejected listings can be sent for review"
      : `${eligible} of ${selected.length} can be sent`;
  const hintId = useId();

  return (
    <div
      role="region"
      aria-label="Bulk actions"
      className="sticky bottom-4 z-30 flex flex-wrap items-center gap-2 rounded-3xl bg-[#0B4650] px-4 py-3 text-white shadow-lg ring-1 ring-black/5 md:px-5"
    >
      <p className="text-sm font-bold" aria-live="polite">
        {selected.length} selected
      </p>
      <button
        type="button"
        onClick={onClear}
        disabled={busy !== null}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white/75 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
      >
        <X className="h-3.5 w-3.5" aria-hidden />
        Clear
      </button>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <span
          id={hintId}
          className="hidden text-[11px] font-semibold text-white/60 sm:inline"
        >
          {reviewHint}
        </span>
        <button
          type="button"
          onClick={onSendForReview}
          disabled={busy !== null || eligible === 0}
          title={reviewHint}
          aria-describedby={hintId}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0B4650] shadow-sm transition-colors hover:bg-[#F9F8F6] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy === "review" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          ) : (
            <Send className="h-3.5 w-3.5" aria-hidden />
          )}
          {busy === "review" ? "Sending…" : "Send for review"}
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={busy !== null}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#9A3412] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy === "delete" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          ) : (
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
          )}
          {busy === "delete" ? "Deleting…" : "Delete"}
        </button>
      </div>
    </div>
  );
}

/* ---------- Modal shell ---------- */

function Modal({
  title,
  onClose,
  busy,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  busy: boolean;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    // Focus the first control (Cancel / note field), never the destructive one.
    const first = panelRef.current?.querySelector<HTMLElement>(
      "[data-autofocus]",
    );
    first?.focus();
    return () => previous?.focus?.();
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape" && !busy) {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !panelRef.current) return;
    // Keep Tab inside the dialog.
    const focusable = Array.from(
      panelRef.current.querySelectorAll<HTMLElement>(
        "button:not([disabled]), textarea:not([disabled]), input:not([disabled]), a[href]",
      ),
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B4650]/30 p-4 backdrop-blur-[1px] sm:items-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="w-full max-w-md rounded-3xl bg-white p-5 shadow-xl ring-1 ring-[#0B4650]/10 md:p-6"
      >
        <h2
          id={titleId}
          className="font-display text-lg font-bold text-[#0B4650]"
        >
          {title}
        </h2>
        <div className="mt-3 space-y-3 text-sm text-[#0B4650]/75">
          {children}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          {footer}
        </div>
      </div>
    </div>
  );
}

const cancelClass =
  "rounded-full px-4 py-2 text-sm font-semibold text-[#0B4650]/70 transition-colors hover:bg-[#0B4650]/8 hover:text-[#0B4650] disabled:opacity-50";

/* ---------- Delete confirm ---------- */

export function BulkDeleteDialog({
  rows,
  busy,
  onCancel,
  onConfirm,
}: {
  rows: AdminListing[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const shown = rows.slice(0, 5);
  const more = rows.length - shown.length;
  const published = rows.filter((r) => r.status === "published").length;

  return (
    <Modal
      title={`Delete ${plural(rows.length, "listing")}?`}
      onClose={onCancel}
      busy={busy}
      footer={
        <>
          <button
            type="button"
            data-autofocus
            onClick={onCancel}
            disabled={busy}
            className={cancelClass}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#C2410C] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#9A3412] disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Trash2 className="h-4 w-4" aria-hidden />
            )}
            {busy ? "Deleting…" : `Delete ${plural(rows.length, "listing")}`}
          </button>
        </>
      }
    >
      <ul className="space-y-1 rounded-2xl bg-[#F9F8F6] px-4 py-3 text-sm font-semibold text-[#0B4650]">
        {shown.map((r) => (
          <li key={r.id} className="truncate" title={r.title}>
            {r.title}
          </li>
        ))}
        {more > 0 ? (
          <li className="text-xs font-medium text-[#0B4650]/55">
            and {more} more
          </li>
        ) : null}
      </ul>
      <p className="flex items-start gap-2 rounded-2xl bg-[#FFE4C4]/70 px-4 py-3 text-sm font-semibold text-[#8C3F24]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          This can&rsquo;t be undone.
          {published > 0
            ? ` ${published} of these ${published === 1 ? "is" : "are"} published and will disappear from the site immediately.`
            : null}
        </span>
      </p>
      <p className="text-xs text-[#0B4650]/55">
        Listings that people are tracking in their applications can&rsquo;t be
        deleted; they&rsquo;ll be reported back and stay selected.
      </p>
    </Modal>
  );
}

/* ---------- Send-for-review confirm ---------- */

export function BulkReviewDialog({
  rows,
  busy,
  onCancel,
  onConfirm,
}: {
  rows: AdminListing[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  const noteId = useId();
  const eligible = rows.filter(canSendForReview).length;
  const skipped = rows.length - eligible;

  return (
    <Modal
      title={`Send ${plural(eligible, "listing")} for review?`}
      onClose={onCancel}
      busy={busy}
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={cancelClass}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(note)}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0B4650] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#062E35] disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Send className="h-4 w-4" aria-hidden />
            )}
            {busy ? "Sending…" : "Send for review"}
          </button>
        </>
      }
    >
      <p>
        {eligible} of {rows.length} selected{" "}
        {rows.length === 1 ? "listing is" : "listings are"} Pending or
        Rejected and will be sent.
        {skipped > 0
          ? ` The other ${skipped} ${skipped === 1 ? "is" : "are"} skipped.`
          : null}{" "}
        Listings from auto-approved contributors are published right away.
      </p>
      <div>
        <label
          htmlFor={noteId}
          className="text-xs font-bold uppercase tracking-wider text-[#0B4650]/50"
        >
          Note for reviewers <span className="normal-case">(optional)</span>
        </label>
        <textarea
          id={noteId}
          data-autofocus
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={busy}
          maxLength={1000}
          rows={3}
          placeholder="Anything reviewers should know"
          className="mt-1.5 w-full resize-y rounded-xl border border-[#0B4650]/15 bg-white px-3.5 py-2.5 text-sm font-medium text-[#0B4650] outline-none transition-colors placeholder:text-[#0B4650]/35 focus:border-[#0B4650]/35 focus:ring-4 focus:ring-[#0B4650]/5"
        />
      </div>
    </Modal>
  );
}

/* ---------- Result banner ---------- */

export type BulkOutcome = {
  kind: "delete" | "review";
  succeeded: number;
  /** Review only: how many went straight to Published. */
  autoPublished: number;
  /** Review only: selected but not sent (wrong status). */
  skipped: number;
  failed: (BulkListingFailure & { displayTitle: string })[];
};

function outcomeHeadline(o: BulkOutcome): string {
  const parts: string[] = [];
  if (o.kind === "delete") {
    if (o.succeeded > 0) parts.push(`Deleted ${plural(o.succeeded, "listing")}`);
    if (o.failed.length > 0)
      parts.push(
        o.succeeded > 0
          ? `${o.failed.length} couldn't be deleted`
          : `Couldn't delete ${plural(o.failed.length, "listing")}`,
      );
  } else {
    if (o.succeeded > 0)
      parts.push(
        `Sent ${o.succeeded} for review${
          o.autoPublished > 0 ? ` (${o.autoPublished} auto-published)` : ""
        }`,
      );
    if (o.failed.length > 0)
      parts.push(
        o.succeeded > 0
          ? `${o.failed.length} couldn't be sent`
          : `Couldn't send ${plural(o.failed.length, "listing")} for review`,
      );
    if (o.skipped > 0)
      parts.push(`${o.skipped} skipped (not Pending or Rejected)`);
  }
  return parts.join(" · ") || "Nothing changed";
}

export function BulkResultBanner({
  outcome,
  onDismiss,
}: {
  outcome: BulkOutcome;
  onDismiss: () => void;
}) {
  const allFailed = outcome.succeeded === 0 && outcome.failed.length > 0;
  const tone = allFailed
    ? "bg-[#FFE4C4]/70 text-[#8C3F24]"
    : "bg-[#A3E4D7]/35 text-[#0B4650]";
  const Icon = allFailed ? AlertCircle : CheckCircle2;

  return (
    <div
      role={allFailed ? "alert" : "status"}
      className={`rounded-2xl px-4 py-3 text-sm font-semibold ${tone}`}
    >
      <div className="flex items-start gap-2">
        <Icon
          className={`mt-0.5 h-4 w-4 shrink-0 ${allFailed ? "" : "text-[#0B8A6B]"}`}
          aria-hidden
        />
        <p className="min-w-0 flex-1 break-words">{outcomeHeadline(outcome)}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="rounded-full p-0.5 opacity-70 transition-opacity hover:opacity-100"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {outcome.failed.length > 0 ? (
        <details className="mt-2 pl-6" open={outcome.failed.length <= 3}>
          <summary className="cursor-pointer text-xs font-bold underline-offset-2 hover:underline">
            {plural(outcome.failed.length, "failure")} — still selected below
          </summary>
          <ul className="mt-2 space-y-1.5">
            {outcome.failed.map((f) => (
              <li key={f.id} className="text-xs">
                <span className="font-bold">{f.displayTitle}</span>
                <span className="font-medium opacity-80"> — {f.reason}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
