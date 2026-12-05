"use client";

import Link from "next/link";
import { AlertCircle, X } from "lucide-react";

/** Dismissible error banner; offers a sign-in link for expired sessions. */
export function AdminErrorBanner({
  message,
  session,
  onDismiss,
  action,
}: {
  message: string;
  session?: boolean;
  onDismiss?: () => void;
  /** Optional extra control, e.g. a "Try again" button. */
  action?: React.ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-2xl bg-[#FFE4C4]/70 px-4 py-3 text-sm font-semibold text-[#8C3F24]"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 break-words">
        {message}
        {session ? (
          <>
            {" "}
            <Link
              href="/admin/login"
              className="underline underline-offset-2 hover:text-[#5E2814]"
            >
              Sign in
            </Link>
          </>
        ) : null}
        {action ? <> {action}</> : null}
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="rounded-full p-0.5 text-[#8C3F24]/70 transition-colors hover:text-[#8C3F24]"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
