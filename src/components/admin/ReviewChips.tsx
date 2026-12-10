import Link from "next/link";
import {
  publishedTitle,
  reviewActionMeta,
  reviewActions,
  reviewedByListingsHref,
} from "@/lib/admin/reviewers";
import type { ReviewAction, UserReviewCounts } from "@/lib/api/adminTypes";

const chipClass =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold";

/**
 * Per-action review counts ("4 Approved", "1 Rejected", "6 Published"). With
 * `userId` each chip links to the listings that person acted on; without it
 * they are plain text (e.g. inside a row that is already a link).
 */
export function ReviewChips({
  counts,
  userId,
  actions = reviewActions,
}: {
  counts: UserReviewCounts;
  userId?: string;
  actions?: ReviewAction[];
}) {
  return (
    <ul className="flex flex-wrap items-center gap-1">
      {actions.map((action) => {
        const meta = reviewActionMeta[action];
        const n = counts[action];
        const title = action === "published" ? publishedTitle(counts) : undefined;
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
          <li key={action}>
            {userId ? (
              <Link
                href={reviewedByListingsHref(userId, action)}
                title={title}
                className={`${chipClass} ${tone} transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-[#0B4650]`}
              >
                {content}
              </Link>
            ) : (
              <span className={`${chipClass} ${tone}`} title={title}>
                {content}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
