import { ApiError } from "@/lib/api/client";

/** "512 B", "14.2 KB", "1.40 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const relativeUnits: { unit: Intl.RelativeTimeFormatUnit; seconds: number }[] = [
  { unit: "year", seconds: 365 * 24 * 60 * 60 },
  { unit: "month", seconds: 30 * 24 * 60 * 60 },
  { unit: "week", seconds: 7 * 24 * 60 * 60 },
  { unit: "day", seconds: 24 * 60 * 60 },
  { unit: "hour", seconds: 60 * 60 },
  { unit: "minute", seconds: 60 },
];

/** "3 hours ago", "yesterday", "just now". Empty string for invalid input. */
export function formatRelativeTime(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const diff = Math.round((t - now) / 1000);
  const abs = Math.abs(diff);
  if (abs < 45) return "just now";
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  for (const { unit, seconds } of relativeUnits) {
    if (abs >= seconds) return rtf.format(Math.round(diff / seconds), unit);
  }
  return rtf.format(Math.round(diff / 60), "minute");
}

/** Chip for the status an import created its rows with. */
export function importStatusChip(status: string): {
  label: string;
  badge: string;
  dot: string;
} {
  if (status === "pending_review") {
    return {
      label: "Review",
      badge: "bg-[#D6ECFB] text-[#1F6FB2]",
      dot: "bg-[#1F6FB2]",
    };
  }
  return {
    label: "Draft",
    badge: "bg-[#FFF3C9] text-[#B08D1A]",
    dot: "bg-[#B08D1A]",
  };
}

/** Human-readable message for errors from the import history calls. */
export function describeHistoryError(
  e: unknown,
  action: string,
): { message: string; session: boolean } {
  if (e instanceof ApiError) {
    if (e.status === 401) {
      return {
        message: "Your session has expired. Sign in again to continue.",
        session: true,
      };
    }
    if (e.status === 403) {
      return {
        message: "Your account isn't allowed to view import history.",
        session: false,
      };
    }
    if (e.status === 429) {
      return {
        message: "Too many requests. Wait a moment and try again.",
        session: false,
      };
    }
    if (e.status >= 500) {
      return {
        message: `Couldn't ${action}: the server had a problem (${e.status}). Try again.`,
        session: false,
      };
    }
    return { message: `Couldn't ${action}: ${e.message}`, session: false };
  }
  if (e instanceof TypeError) {
    return {
      message: `Couldn't ${action}: the server can't be reached. Check your connection and try again.`,
      session: false,
    };
  }
  return { message: `Couldn't ${action}. Try again.`, session: false };
}
