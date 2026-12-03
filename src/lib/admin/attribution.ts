import type { AdminListing, ReviewPerson } from "@/lib/api/adminTypes";

/**
 * Who added / reviewed a listing. Every field is optional so responses from
 * an API that predates attribution render as "unknown" instead of crashing.
 */
export type AttributionSource = Pick<AdminListing, "status" | "createdAt"> & {
  addedBy?: ReviewPerson | null;
  addedAt?: string | null;
  reviewedBy?: ReviewPerson | null;
  reviewedAt?: string | null;
  submittedAt?: string | null;
  /** Older review payloads only carry the submitter. */
  submittedBy?: ReviewPerson | null;
};

export type ReviewOutcome =
  | { kind: "accepted"; by: ReviewPerson | null; at: string | null }
  | { kind: "rejected"; by: ReviewPerson | null; at: string | null }
  | { kind: "auto"; at: string | null }
  | null;

/** Display name: the person's name, else their email. */
export function personName(
  p: ReviewPerson | null | undefined,
): string | null {
  if (!p) return null;
  const name = p.name?.trim();
  return name || p.email || null;
}

export function addedByOf(item: AttributionSource): ReviewPerson | null {
  return item.addedBy ?? item.submittedBy ?? null;
}

export function addedAtOf(item: AttributionSource): string | null {
  return item.addedAt ?? item.submittedAt ?? item.createdAt ?? null;
}

/**
 * The review line for a listing: "Accepted by" when published, "Rejected by"
 * when rejected, nothing otherwise. A published extension submission with no
 * reviewer on record went live through auto-approve.
 */
export function reviewOutcomeOf(item: AttributionSource): ReviewOutcome {
  const by = item.reviewedBy ?? null;
  const at = item.reviewedAt ?? null;
  if (item.status === "rejected") return { kind: "rejected", by, at };
  if (item.status !== "published") return null;
  if (!by && !at && item.submittedAt) return { kind: "auto", at: null };
  if (!by && !at) return null;
  return { kind: "accepted", by, at };
}

/** "Accepted by Jane", "Rejected", "Auto-approved" — or null. */
export function reviewOutcomeLabel(outcome: ReviewOutcome): string | null {
  if (!outcome) return null;
  if (outcome.kind === "auto") return "Auto-approved";
  const verb = outcome.kind === "accepted" ? "Accepted" : "Rejected";
  const who = personName(outcome.by);
  return who ? `${verb} by ${who}` : verb;
}

/** "Dec 2" this year, "Dec 2, 2025" otherwise — or null for bad input. */
export function formatShortDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}
