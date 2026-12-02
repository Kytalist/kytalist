"use client";

import { useState } from "react";
import { XCircle } from "lucide-react";

const MAX_NOTE = 1000;

type Props = {
  /** Used to build unique element ids. */
  idPrefix: string;
  busy?: boolean;
  onCancel: () => void;
  onSubmit: (note: string) => void | Promise<void>;
};

/**
 * Inline "reason for rejection" form; a note is required by the API.
 * Rendered as a plain group (not a <form>) so it can live inside the listing
 * edit form without nesting forms.
 */
export function RejectNoteForm({ idPrefix, busy = false, onCancel, onSubmit }: Props) {
  const [note, setNote] = useState("");
  const trimmed = note.trim();
  const fieldId = `${idPrefix}-reject-note`;

  function submit() {
    if (!trimmed || busy) return;
    void onSubmit(trimmed);
  }

  return (
    <div
      role="group"
      aria-labelledby={`${fieldId}-label`}
      className="space-y-2.5 rounded-2xl bg-[#FFE4C4]/35 p-3.5 ring-1 ring-[#B4532A]/15"
    >
      <label
        id={`${fieldId}-label`}
        htmlFor={fieldId}
        className="block text-xs font-bold text-[#8C3F24]"
      >
        Reason for rejection <span aria-hidden>*</span>
      </label>
      <textarea
        id={fieldId}
        autoFocus
        rows={3}
        maxLength={MAX_NOTE}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            submit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            onCancel();
          }
        }}
        placeholder="e.g. Duplicate of an existing listing, or not a student opportunity"
        className="w-full rounded-xl border border-[#0B4650]/15 bg-white px-3.5 py-2.5 text-sm font-medium text-[#0B4650] outline-none transition-colors placeholder:text-[#0B4650]/35 focus:border-[#0B4650]/35 focus:ring-4 focus:ring-[#0B4650]/5"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[#0B4650]/50">
          Shown to the submitter. {note.length}/{MAX_NOTE}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-full px-3 py-1.5 text-xs font-semibold text-[#0B4650]/70 transition-colors hover:bg-[#0B4650]/8 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy || !trimmed}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#B4532A] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#8C3F24] disabled:opacity-50"
          >
            <XCircle className="h-3.5 w-3.5" aria-hidden />
            {busy ? "Rejecting…" : "Reject submission"}
          </button>
        </div>
      </div>
    </div>
  );
}
