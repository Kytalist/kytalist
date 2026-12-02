import Link from "next/link";
import {
  addedByListingsHref,
  contributionStatuses,
} from "@/lib/admin/contributors";
import { getListingStatusMeta } from "@/lib/admin/listingStatus";
import type {
  AdminListingStatus,
  UserListingCounts,
} from "@/lib/api/adminTypes";

const chipClass =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold";

/**
 * Small per-status counts ("3 Pending", "5 Published", …) in the panel's status
 * colours. With `userId` each chip links to that user's filtered listings;
 * without it they are plain text (e.g. inside a row that is already a link).
 */
export function ContributionChips({
  counts,
  userId,
  statuses = contributionStatuses,
}: {
  counts: UserListingCounts;
  userId?: string;
  statuses?: AdminListingStatus[];
}) {
  return (
    <ul className="flex flex-wrap items-center gap-1">
      {statuses.map((status) => {
        const meta = getListingStatusMeta(status);
        const n = counts[status] ?? 0;
        const content = (
          <>
            <span
              className={`h-1.5 w-1.5 rounded-full ${meta.dot}`}
              aria-hidden
            />
            {n} {meta.label}
          </>
        );
        const tone = `${meta.badge} ${n === 0 ? "opacity-55" : ""}`;
        return (
          <li key={status}>
            {userId ? (
              <Link
                href={addedByListingsHref(userId, status)}
                className={`${chipClass} ${tone} transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-[#0B4650]`}
              >
                {content}
              </Link>
            ) : (
              <span className={`${chipClass} ${tone}`}>{content}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
