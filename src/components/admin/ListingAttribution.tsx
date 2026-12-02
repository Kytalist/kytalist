"use client";

import { CheckCircle2, Send, UserRound, XCircle } from "lucide-react";
import {
  addedAtOf,
  addedByOf,
  personName,
  reviewOutcomeLabel,
  reviewOutcomeOf,
  type AttributionSource,
} from "@/lib/admin/attribution";
import { formatAdminDateTime } from "@/lib/admin/listingStatus";
import type { ReviewPerson } from "@/lib/api/adminTypes";

export type ListingAttributionData = AttributionSource & {
  sentForReviewAt?: string | null;
  sentForReviewBy?: ReviewPerson | null;
};

/** "Added by X · date", "Sent for review by Y · date" and the review line. */
export function ListingAttribution({ item }: { item: ListingAttributionData }) {
  const addedBy = addedByOf(item);
  const addedName = personName(addedBy);
  const addedAt = formatAdminDateTime(addedAtOf(item));
  const sentName = personName(item.sentForReviewBy);
  const sentAt = formatAdminDateTime(item.sentForReviewAt);
  const outcome = reviewOutcomeOf(item);
  const outcomeLabel = reviewOutcomeLabel(outcome);
  const outcomeAt =
    outcome && outcome.kind !== "auto" ? formatAdminDateTime(outcome.at) : null;
  const outcomeEmail =
    outcome && outcome.kind !== "auto" ? outcome.by?.email : undefined;

  const added = addedName
    ? `Added by ${addedName}${addedAt ? ` · ${addedAt}` : ""}`
    : addedAt
      ? `Added ${addedAt}`
      : null;
  const sent =
    sentName || sentAt
      ? `Sent for review${sentName ? ` by ${sentName}` : ""}${sentAt ? ` · ${sentAt}` : ""}`
      : null;
  const reviewed = outcomeLabel
    ? `${outcomeLabel}${outcomeAt ? ` · ${outcomeAt}` : ""}`
    : null;

  if (!added && !sent && !reviewed) return null;

  return (
    <section
      aria-label="Listing history"
      className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-2xl bg-white/70 px-4 py-2.5 text-xs font-medium text-[#0B4650]/65 ring-1 ring-[#0B4650]/8"
    >
      {added ? (
        <span
          className="inline-flex min-w-0 items-center gap-1.5"
          title={addedBy?.email ?? undefined}
        >
          <UserRound className="h-3.5 w-3.5 shrink-0 text-[#0B4650]/40" aria-hidden />
          <span className="truncate">{added}</span>
        </span>
      ) : null}
      {sent ? (
        <span
          className="inline-flex min-w-0 items-center gap-1.5"
          title={item.sentForReviewBy?.email ?? undefined}
        >
          <Send className="h-3.5 w-3.5 shrink-0 text-[#1F6FB2]/70" aria-hidden />
          <span className="truncate">{sent}</span>
        </span>
      ) : null}
      {reviewed && outcome ? (
        <span
          className={`inline-flex min-w-0 items-center gap-1.5 font-semibold ${
            outcome.kind === "rejected" ? "text-[#B4532A]" : "text-[#0B8A6B]"
          }`}
          title={outcomeEmail}
        >
          {outcome.kind === "rejected" ? (
            <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
          )}
          <span className="truncate">{reviewed}</span>
        </span>
      ) : null}
    </section>
  );
}
