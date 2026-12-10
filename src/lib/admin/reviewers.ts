import { listingStatusMeta } from "@/lib/admin/listingStatus";
import type {
  AdminUser,
  ReviewAction,
  UserReviewCounts,
} from "@/lib/api/adminTypes";

/** Order used wherever per-person review counts are shown. */
export const reviewActions: ReviewAction[] = [
  "approved",
  "rejected",
  "published",
];

type ReviewActionMeta = {
  /** Chip label ("Approved"). */
  label: string;
  /** Filter chip prefix ("Approved by"). */
  byLabel: string;
  badge: string;
  dot: string;
};

/**
 * Approved and Rejected reuse the listing status colours; Published uses the
 * brand mint so it stays distinguishable from Approved next to it.
 */
export const reviewActionMeta: Record<ReviewAction, ReviewActionMeta> = {
  approved: {
    label: "Approved",
    byLabel: "Approved by",
    badge: listingStatusMeta.published.badge,
    dot: listingStatusMeta.published.dot,
  },
  rejected: {
    label: "Rejected",
    byLabel: "Rejected by",
    badge: listingStatusMeta.rejected.badge,
    dot: listingStatusMeta.rejected.dot,
  },
  published: {
    label: "Published",
    byLabel: "Published by",
    badge: "bg-[#A3E4D7] text-[#0B4650]",
    dot: "bg-[#0B4650]",
  },
};

export function parseReviewAction(value: string | null): ReviewAction | "" {
  return reviewActions.includes(value as ReviewAction)
    ? (value as ReviewAction)
    : "";
}

/** "Approved by" / "Rejected by" / "Published by" / "Reviewed by" (any). */
export function reviewedByLabel(action: ReviewAction | ""): string {
  return action ? reviewActionMeta[action].byLabel : "Reviewed by";
}

/**
 * The listings page filtered to what a person reviewed ("me" or a user id),
 * optionally narrowed to one action.
 */
export function reviewedByListingsHref(
  userId: string,
  action?: ReviewAction | "",
): string {
  const params = new URLSearchParams({ reviewedBy: userId });
  if (action) params.set("reviewAction", action);
  return `/admin/listings?${params.toString()}`;
}

function isCount(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Validates a `reviewCounts` payload. Anything malformed (or missing, as from
 * older API builds) is null so callers hide the numbers instead of showing
 * zeros. Optional sub-fields fall back to safe values.
 */
export function normalizeReviewCounts(raw: unknown): UserReviewCounts | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Partial<UserReviewCounts>;
  if (!isCount(c.reviewed) || !isCount(c.published)) return null;
  const last30 = (c.last30Days ?? {}) as Partial<UserReviewCounts["last30Days"]>;
  return {
    reviewed: c.reviewed,
    approved: isCount(c.approved) ? c.approved : 0,
    rejected: isCount(c.rejected) ? c.rejected : 0,
    published: c.published,
    publishedListings: isCount(c.publishedListings)
      ? c.publishedListings
      : c.published,
    last30Days: {
      reviewed: isCount(last30.reviewed) ? last30.reviewed : 0,
      published: isCount(last30.published) ? last30.published : 0,
    },
    lastReviewedAt:
      typeof c.lastReviewedAt === "string" ? c.lastReviewedAt : null,
  };
}

/** Review counts if the API sent them, else null. */
export function reviewCountsOf(
  user: Pick<AdminUser, "reviewCounts">,
): UserReviewCounts | null {
  return normalizeReviewCounts(user.reviewCounts);
}

/**
 * Tooltip for the Published number when a listing was published more than
 * once ("7 publishes across 5 listings"), else undefined.
 */
export function publishedTitle(counts: UserReviewCounts): string | undefined {
  if (counts.publishedListings === counts.published) return undefined;
  return `${counts.published} publishes across ${counts.publishedListings} listing${
    counts.publishedListings === 1 ? "" : "s"
  }`;
}
