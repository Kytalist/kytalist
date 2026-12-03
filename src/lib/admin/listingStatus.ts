import type { AdminListingStatus } from "@/lib/api/adminTypes";

type StatusMeta = {
  label: string;
  /** Pill background + text colour. */
  badge: string;
  /** Small status dot colour. */
  dot: string;
};

const fallback: StatusMeta = {
  label: "Unknown",
  badge: "bg-[#0B4650]/6 text-[#0B4650]/60",
  dot: "bg-[#0B4650]/40",
};

export const listingStatusMeta: Record<AdminListingStatus, StatusMeta> = {
  published: {
    label: "Published",
    badge: "bg-[#A3E4D7]/45 text-[#0B8A6B]",
    dot: "bg-[#0B8A6B]",
  },
  draft: {
    label: "Pending",
    badge: "bg-[#FFF3C9] text-[#B08D1A]",
    dot: "bg-[#B08D1A]",
  },
  pending_review: {
    label: "In review",
    badge: "bg-[#D6ECFB] text-[#1F6FB2]",
    dot: "bg-[#1F6FB2]",
  },
  rejected: {
    label: "Rejected",
    badge: "bg-[#FFE4C4]/70 text-[#8C3F24]",
    dot: "bg-[#B4532A]",
  },
};

/** Tolerates statuses this build does not know about yet. */
export function getListingStatusMeta(status: string): StatusMeta {
  return (
    listingStatusMeta[status as AdminListingStatus] ?? {
      ...fallback,
      label: status || fallback.label,
    }
  );
}

/** "Dec 2, 2026, 3:04 PM" — or null for missing/invalid input. */
export function formatAdminDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
