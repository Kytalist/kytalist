"use client";

import { useEffect, useState } from "react";
import { adminGetReviewCount } from "@/lib/api/adminApi";
import { getSupabaseAccessToken } from "@/lib/supabase/client";

const CHANGED_EVENT = "kytalist:review-count-changed";
const POLL_MS = 60_000;

/** Ask any mounted badge to refetch (call after approve/reject). */
export function notifyReviewCountChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHANGED_EVENT));
  }
}

/**
 * Pending submission count for the sidebar badge. Returns null until loaded
 * or when disabled (non-admins cannot call the review endpoints).
 */
export function usePendingReviewCount(enabled: boolean): number | null {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    async function refresh() {
      try {
        const token = await getSupabaseAccessToken();
        const res = await adminGetReviewCount(token);
        if (!cancelled) setCount(res.data.pending);
      } catch {
        // The badge is decorative; keep the last known value.
      }
    }

    void refresh();
    const interval = window.setInterval(refresh, POLL_MS);
    const onFocus = () => void refresh();
    window.addEventListener(CHANGED_EVENT, onFocus);
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener(CHANGED_EVENT, onFocus);
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled]);

  return enabled ? count : null;
}
