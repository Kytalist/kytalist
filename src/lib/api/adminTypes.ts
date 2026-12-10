import type { Listing } from "@/lib/api/types";

export type AdminListingStatus =
  | "draft"
  | "published"
  | "pending_review"
  | "rejected";

export type AdminListing = Omit<Listing, "eventStartAt" | "eventEndAt"> & {
  status: AdminListingStatus;
  deadlineAt: string | null;
  eventStartAt: string | null;
  eventEndAt: string | null;
  featured: boolean;
  /** Legacy; derived server-side from `country`. Do not send. */
  international: boolean;
  /** ISO-2 (uppercase) where the event happens; null = online / worldwide. */
  country: string | null;
  trendingOrder: number | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  authorId: string | null;
  /** Submission metadata (read-only; set by the extension submission flow). */
  sourceUrl?: string | null;
  submittedAt?: string | null;
  reviewNote?: string | null;
  /**
   * Attribution. Optional because older API builds omit it; treat a missing
   * value as null. `addedBy` is the submitter, else the author.
   */
  addedBy?: ReviewPerson | null;
  addedAt?: string | null;
  reviewedBy?: ReviewPerson | null;
  reviewedAt?: string | null;
  /** Who last moved it into review (Pending → In review). */
  sentForReviewAt?: string | null;
  sentForReviewBy?: ReviewPerson | null;
  /** The CSV import that created it (null/missing = not imported). */
  importId?: string | null;
};

export type ReviewPerson = {
  id: string;
  email: string;
  name: string | null;
};

/** A submitted listing as returned by `/admin/review`. */
export type ReviewItem = AdminListing & {
  sourceUrl: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  submittedBy: ReviewPerson | null;
  reviewedBy: ReviewPerson | null;
};

export type ReviewStatusFilter = "pending_review" | "rejected" | "published";

export type ReviewCount = { pending: number };

export type AdminUserRole = "user" | "admin" | "staff";

export type AdminUser = {
  id: string;
  email: string;
  name: string | null;
  role: AdminUserRole;
  emailVerified: boolean;
  /** Extension submissions from this user go live without review. */
  autoApproveSubmissions?: boolean;
  /**
   * Listings this user added (submitter, else author), by status. Optional
   * because older API builds omit it; hide the numbers when missing.
   */
  listingCounts?: UserListingCounts;
  /**
   * Review / publish actions this user took, from the audit log. Optional
   * because older API builds omit it; hide the numbers when missing.
   */
  reviewCounts?: UserReviewCounts;
  createdAt: string;
  updatedAt: string;
};

export type UserListingCounts = {
  total: number;
  draft: number;
  pending_review: number;
  published: number;
  rejected: number;
  /** Added in the last 30 days. */
  last30Days: number;
  /** ISO time of their most recently added listing. */
  lastAddedAt: string | null;
};

/** What a reviewer did to a listing (`reviewAction` on `/admin/listings`). */
export type ReviewAction = "approved" | "rejected" | "published";

/**
 * Per-person review & publish counts, built from the audit log (history, so
 * they never drop when someone else acts on the listing later).
 * `GET /admin/users` → `reviewCounts`; `GET /me/review-stats` → `data`.
 */
export type UserReviewCounts = {
  /** approved + rejected. */
  reviewed: number;
  /** Moves from In review (or Rejected) into Published. */
  approved: number;
  /** Moves into Rejected. */
  rejected: number;
  /** Every move into Published (a re-publish counts again). */
  published: number;
  /** Distinct listings this person ever published. */
  publishedListings: number;
  last30Days: { reviewed: number; published: number };
  /** ISO time of their latest approve / reject. */
  lastReviewedAt: string | null;
};

export type AdminStats = {
  listings: {
    byStatus: Record<string, number>;
    byCategory: Record<string, number>;
    total: number;
  };
  users: {
    byRole: Record<string, number>;
    total: number;
  };
  engagement: {
    views: number;
    clicks: number;
    saves: number;
    applications: number;
  };
};

/** `GET /admin/stats/visitors` (admin only). Days are UTC `YYYY-MM-DD`. */
export type VisitorStats = {
  from: string;
  to: string;
  days: number;
  /** Sum of daily unique visitors in the range. */
  total: number;
  /** Desc by visitors; `share` is 0..1; "XX" = unknown country. */
  countries: { country: string; visitors: number; share: number }[];
  /** Every day in the range, zero-filled, ascending. */
  daily: { day: string; visitors: number }[];
};

/** `GET /admin/listings/countries`: listing count per country (null = online). */
export type ListingCountryCount = {
  country: string | null;
  count: number;
};

export type TestimonialAdmin = {
  id: string;
  name: string;
  role: string | null;
  quote: string;
  avatar: string | null;
  published: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SubscriberRow = {
  id: string;
  email: string;
  status: string;
  confirmedAt: string | null;
  createdAt: string;
};

export type AuditLogRow = {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  createdAt: string;
};

export type ListEnvelope<T> = {
  data: T[];
  meta: { total: number; limit: number; offset: number };
};

export type ItemEnvelope<T> = { data: T };

export type SignedUpload = {
  path: string;
  uploadUrl: string;
  publicUrl: string;
  token: string;
};

export type FormatDescriptionRequest = {
  title?: string;
  org?: string;
  location?: string;
  region?: string;
  /** ISO-2 country of the event; adds "Country: <name>" to the AI prompt. */
  country?: string;
  category?: "academic" | "professional" | "competition" | "opportunity";
  deadline?: string;
  deadlineAt?: string;
  eventUrl?: string;
  types?: string[];
  cost?: "Free" | "Paid" | "Stipend";
  grades?: string[];
  sourceText?: string;
  currentDescription?: string;
};

export type FormatDescriptionResult = {
  markdown: string;
  model: string;
  /** Which key produced the draft (newer API builds only). */
  source?: "own" | "org" | "openrouter" | "none";
  /** "none" source: no model kept the text, so the original was formatted in code. */
  fidelity?: { path: string; coverage: number | null };
  warnings?: string[];
  /** Facts from the input that the draft does not contain. */
  coverage: {
    checked: number;
    missing: string[];
  };
};

export type AiQuotaResult = {
  freeModelDaily: {
    used: number;
    limit: number;
    remaining: number;
  } | null;
};

/* ---------- AI settings (Gemini keys, model routing, usage) ---------- */

/** Which key a submission would use right now. */
export type AiKeySource = "own" | "org" | "openrouter" | "none";

export type AiModelTier = "quality" | "lite" | "bulk";

/** Pipeline steps: structured fields, Markdown description, long-page excerpt. */
export type AiStep = "fields" | "description" | "excerpt";

/** Per-step first-choice model; an omitted step means "Auto". */
export type AiOverrides = Partial<Record<AiStep, string>>;

export type AiModel = {
  id: string;
  displayName: string;
  tier: AiModelTier;
};

export type AiModelUsage = {
  model: string;
  displayName: string;
  tier: string;
  usedToday: number;
  rpd: number | null;
  rpm: number | null;
  limitedToday: boolean;
};

/**
 * `GET /me/ai-settings` (own key) and `GET /admin/ai-settings` (org key, where
 * `own` describes the organization credential). The full key is never sent.
 */
export type AiSettings = {
  own: {
    hasKey: boolean;
    keyLast4: string | null;
    status: "valid" | "invalid" | null;
    updatedAt: string | null;
  };
  activeSource: AiKeySource;
  org: { hasKey: boolean };
  routing: Record<AiStep, string[]>;
  overrides: AiOverrides;
  models: AiModel[];
  usage: AiModelUsage[];
  /** Next midnight in America/Los_Angeles, ISO. */
  resetsAt: string;
  /** Admin endpoint only: env `GEMINI_API_KEY` is set on the server. */
  envKeyPresent?: boolean;
};

/** `geminiApiKey: null` deletes the key; omit it to leave the key unchanged. */
export type AiSettingsUpdate = {
  geminiApiKey?: string | null;
  overrides?: AiOverrides;
};

export type AiTestResult = { ok: boolean; model?: string };

export type AiTeamUsageRow = {
  scope: string;
  user: { id: string; email: string; name: string | null } | null;
  keyLast4: string | null;
  totalRequests: number;
  byModel: { model: string; requests: number; rpd: number | null }[];
};

/* ---------- CSV import ---------- */

export type ImportRowStatus = "ok" | "warning" | "error" | "duplicate";

/** Normalized values a CSV row will be saved with. */
export type ImportListingPreview = {
  title: string;
  org: string;
  location: string;
  /** ISO-2 code, or null for online. */
  country: string | null;
  category: string;
  types: string[];
  eventStartAt: string | null;
  eventEndAt: string | null;
  deadline: string | null;
  deadlineAt: string | null;
  eventUrl: string | null;
  image: string;
  cost: string | null;
  grades: string[];
};

export type ImportPreviewRow = {
  /** 1-based CSV line number (header = 1). */
  line: number;
  status: ImportRowStatus;
  errors: string[];
  warnings: string[];
  /** Null for error rows. */
  listing: ImportListingPreview | null;
  /** Trimmed raw cells, present on every row (useful when `listing` is null). */
  raw?: { title?: string; org?: string; location?: string };
  /**
   * Existing listing: `{ id, title }`. Earlier row in the same file:
   * `{ id: "", title, line }` (no listing to link to yet).
   */
  duplicateOf?: { id: string; title: string; line?: number };
};

export type ImportPreviewResult = {
  rows: ImportPreviewRow[];
  summary: {
    total: number;
    ok: number;
    warning: number;
    error: number;
    duplicate: number;
  };
  ignoredColumns: string[];
};

export type ImportCommitStatus = "draft" | "pending_review";

export type ImportCommitRequest = {
  csv: string;
  status: ImportCommitStatus;
  skipDuplicates: boolean;
  /** Original file name, recorded in the import history. */
  fileName?: string;
};

export type ImportCommitResult = {
  created: { line: number; id: string; title: string }[];
  skipped: { line: number; reason: string }[];
  /** History record id; null when nothing was created (nothing recorded). */
  importId?: string | null;
};

/* ---------- CSV import history ---------- */

/** One committed import, as listed in `/admin/listings/imports`. */
export type ListingImportSummary = {
  id: string;
  createdAt: string;
  fileName: string;
  /** Bytes. */
  fileSize: number;
  status: ImportCommitStatus;
  skipDuplicates: boolean;
  totalRows: number;
  createdCount: number;
  skippedCount: number;
  warningCount: number;
  errorCount: number;
  duplicateCount: number;
  /** Null if the user who ran it was deleted. */
  actor: ReviewPerson | null;
};

export type ListingImportDetail = ListingImportSummary & {
  result: {
    created: { line: number; id: string; title: string }[];
    skipped: { line: number; reason: string }[];
  };
  /** Current state of listings still linked to the import (deleted ones absent). */
  listings: {
    id: string;
    title: string;
    status: AdminListingStatus;
    country: string | null;
    createdAt: string;
  }[];
};

/* ---------- Bulk listing actions ---------- */

/** Failure codes the bulk endpoints report per listing. */
export type BulkListingFailureCode =
  | "NOT_FOUND"
  | "INVALID_STATUS"
  | "INCOMPLETE_LISTING"
  | "LISTING_HAS_APPLICATIONS"
  | "FORBIDDEN_PUBLISH"
  | (string & {});

export type BulkListingFailure = {
  id: string;
  /** Null when the listing no longer exists. */
  title: string | null;
  code: BulkListingFailureCode;
  reason: string;
};

/** `POST /admin/listings/bulk/delete` → `data`. */
export type BulkDeleteListingsResult = {
  succeeded: { id: string; title: string }[];
  failed: BulkListingFailure[];
};

/** `POST /admin/listings/bulk/send-for-review` → `data`. */
export type BulkSendForReviewResult = {
  succeeded: {
    id: string;
    title: string;
    /** "published" when the owner has auto-approve on. */
    status: "pending_review" | "published";
  }[];
  failed: BulkListingFailure[];
};
