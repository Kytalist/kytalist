import type {
  AdminListingStatus,
  AdminUser,
  UserListingCounts,
} from "@/lib/api/adminTypes";

/** Status order used wherever per-user counts are shown. */
export const contributionStatuses: AdminListingStatus[] = [
  "draft",
  "pending_review",
  "published",
  "rejected",
];

/**
 * The listings page filtered to what a user added ("me" or a user id),
 * optionally narrowed to one status.
 */
export function addedByListingsHref(
  userId: string,
  status?: AdminListingStatus | "",
): string {
  const params = new URLSearchParams({ addedBy: userId });
  if (status) params.set("status", status);
  return `/admin/listings?${params.toString()}`;
}

/**
 * Counts if the API sent them. Older API builds omit `listingCounts`; callers
 * hide the numbers instead of showing zeros.
 */
export function listingCountsOf(
  user: Pick<AdminUser, "listingCounts">,
): UserListingCounts | null {
  const c = user.listingCounts;
  if (!c || typeof c.total !== "number") return null;
  return c;
}
