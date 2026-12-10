"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Inbox,
  XCircle,
} from "lucide-react";
import { RejectNoteForm } from "@/components/admin/RejectNoteForm";
import { notifyReviewCountChanged } from "@/components/admin/usePendingReviewCount";
import {
  formatAdminDateTime,
  getListingStatusMeta,
} from "@/lib/admin/listingStatus";
import { safeHttpUrl, urlHost } from "@/lib/admin/safeUrl";
import {
  adminApproveSubmission,
  adminRejectSubmission,
} from "@/lib/api/adminApi";
import type { AdminListingStatus, ReviewItem } from "@/lib/api/adminTypes";
import { ApiError } from "@/lib/api/client";
import { getSupabaseAccessToken } from "@/lib/supabase/client";

type Props = {
  listingId: string;
  status: AdminListingStatus;
  sourceUrl: string | null;
  submittedAt: string | null;
  reviewNote: string | null;
  /** Admins and staff may approve or reject. */
  canReview: boolean;
  disabled?: boolean;
  /** Runs before approving (e.g. to save unsaved edits). Throw to abort. */
  onBeforeApprove?: () => Promise<void>;
  onReviewed: (item: ReviewItem) => void;
};

/**
 * Submission context on the listing edit page: where it came from, the
 * review note, and (for admins) Approve / Reject while it is pending.
 */
export function SubmissionReviewBanner({
  listingId,
  status,
  sourceUrl,
  submittedAt,
  reviewNote,
  canReview,
  disabled = false,
  onBeforeApprove,
  onReviewed,
}: Props) {
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pending = status === "pending_review";
  const rejected = status === "rejected";
  const meta = getListingStatusMeta(status);
  const safeSource = safeHttpUrl(sourceUrl);
  const submittedLabel = formatAdminDateTime(submittedAt);

  async function approve() {
    setBusy("approve");
    setError(null);
    setNotice(null);
    try {
      if (onBeforeApprove) await onBeforeApprove();
      const token = await getSupabaseAccessToken();
      const res = await adminApproveSubmission(token, listingId);
      onReviewed(res.data);
      notifyReviewCountChanged();
      setRejecting(false);
      setNotice("Approved. This listing is now published.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Approve failed");
    } finally {
      setBusy(null);
    }
  }

  async function reject(note: string) {
    setBusy("reject");
    setError(null);
    setNotice(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminRejectSubmission(token, listingId, note);
      onReviewed(res.data);
      notifyReviewCountChanged();
      setRejecting(false);
      setNotice("Rejected. The submitter will see your note.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Reject failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section
      aria-label="Submission review"
      className={`space-y-3 rounded-3xl p-4 shadow-sm ring-1 md:p-5 ${
        pending
          ? "bg-[#D6ECFB]/45 ring-[#1F6FB2]/15"
          : rejected
            ? "bg-[#FFE4C4]/35 ring-[#B4532A]/15"
            : "bg-white ring-[#0B4650]/8"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${meta.badge}`}
          >
            <Inbox className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#0B4650]">
              {pending
                ? "This listing is in review"
                : rejected
                  ? "This listing was rejected"
                  : status === "draft"
                    ? "Pending: edit it, then send it for review"
                    : "Submitted from the browser extension"}
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#0B4650]/60">
              {pending
                ? canReview
                  ? "It is hidden from the site until approved. Edits are saved when you approve."
                  : "It is hidden from the site until an admin approves it."
                : rejected
                  ? "It stays hidden from the site. Fix it using the note below, then send it for review again."
                  : status === "draft"
                    ? "It is hidden from the site until it is sent for review and approved."
                    : `Status: ${meta.label}.`}
              {submittedLabel ? ` Submitted ${submittedLabel}.` : null}
            </p>
            {safeSource ? (
              <a
                href={safeSource}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 inline-flex max-w-full items-center gap-1.5 text-xs font-semibold text-[#1F6FB2] hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate">
                  Source: {urlHost(safeSource)}
                </span>
              </a>
            ) : null}
          </div>
        </div>

        {canReview && pending && !rejecting ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled || busy !== null}
              onClick={approve}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0B4650] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#062E35] disabled:opacity-60"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              {busy === "approve" ? "Approving…" : "Save & approve"}
            </button>
            <button
              type="button"
              disabled={disabled || busy !== null}
              onClick={() => {
                setRejecting(true);
                setError(null);
                setNotice(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#B4532A]/40 bg-white/80 px-4 py-2 text-xs font-semibold text-[#B4532A] transition-colors hover:bg-[#FFE4C4]/60 disabled:opacity-60"
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden />
              Reject
            </button>
          </div>
        ) : null}

        {canReview && rejected ? (
          <Link
            href="/admin/review?status=rejected"
            className="text-xs font-semibold text-[#0B4650]/65 hover:text-[#0B4650]"
          >
            View rejected submissions
          </Link>
        ) : null}
      </div>

      {reviewNote ? (
        <div
          className={`rounded-2xl ${
            rejected
              ? "bg-white px-4 py-3 ring-2 ring-[#B4532A]/30"
              : "bg-white/80 px-3.5 py-2.5 ring-1 ring-[#0B4650]/8"
          }`}
        >
          <p
            className={`text-[11px] font-bold uppercase tracking-wider ${
              rejected ? "text-[#B4532A]" : "text-[#0B4650]/45"
            }`}
          >
            {rejected ? "Why it was rejected" : "Review note"}
          </p>
          <p
            className={`mt-1 whitespace-pre-wrap break-words text-[#0B4650]/80 ${
              rejected ? "text-[15px] font-medium" : "text-sm"
            }`}
          >
            {reviewNote}
          </p>
        </div>
      ) : null}

      {canReview && pending && rejecting ? (
        <RejectNoteForm
          idPrefix={`listing-${listingId}`}
          busy={busy === "reject"}
          onCancel={() => setRejecting(false)}
          onSubmit={reject}
        />
      ) : null}

      {notice ? (
        <p
          role="status"
          className="flex items-center gap-2 text-xs font-semibold text-[#0B8A6B]"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {notice}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="flex items-center gap-2 text-xs font-semibold text-[#8C3F24]"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      ) : null}
    </section>
  );
}
