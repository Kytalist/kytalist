"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import {
  normalizeReviewCounts,
  publishedTitle,
  reviewedByListingsHref,
} from "@/lib/admin/reviewers";
import { getMyReviewStats } from "@/lib/api/adminApi";
import type { UserReviewCounts } from "@/lib/api/adminTypes";
import { getSupabaseAccessToken } from "@/lib/supabase/client";

const linkClass =
  "rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-[#0B4650]";

/**
 * "Your reviews: 12 reviewed · 15 published · 4 in 30 days" for the signed-in
 * admin / staff user, from `/me/review-stats`. Each number links to their own
 * filtered listings. Renders nothing while loading, on error, or when the API
 * predates the endpoint. Bump `refreshKey` to reload (e.g. after a review).
 */
export function MyReviewStats({
  refreshKey = 0,
  className = "",
}: {
  refreshKey?: number;
  className?: string;
}) {
  const [counts, setCounts] = useState<UserReviewCounts | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getSupabaseAccessToken();
        const res = await getMyReviewStats(token);
        if (!cancelled) setCounts(normalizeReviewCounts(res?.data));
      } catch {
        // Decorative: keep whatever was shown before (or nothing).
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (!counts) return null;

  const recent = counts.last30Days;
  return (
    <p
      className={`inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-2xl bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B4650]/70 shadow-sm ring-1 ring-[#0B4650]/10 ${className}`}
    >
      <ClipboardCheck
        className="h-3.5 w-3.5 shrink-0 text-[#0B4650]/55"
        aria-hidden
      />
      <span className="text-[#0B4650]/55">Your reviews:</span>
      <Link
        href={reviewedByListingsHref("me")}
        className={`${linkClass} font-bold text-[#0B4650]`}
      >
        {counts.reviewed} reviewed
      </Link>
      <span aria-hidden className="text-[#0B4650]/35">
        ·
      </span>
      <Link
        href={reviewedByListingsHref("me", "published")}
        title={publishedTitle(counts)}
        className={`${linkClass} font-bold text-[#0B4650]`}
      >
        {counts.published} published
      </Link>
      <span aria-hidden className="text-[#0B4650]/35">
        ·
      </span>
      <span
        title={`Last 30 days: ${recent.reviewed} reviewed, ${recent.published} published`}
      >
        {recent.reviewed} in 30 days
      </span>
    </p>
  );
}
