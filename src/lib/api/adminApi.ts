import {
  ApiError,
  getApiBaseUrl,
  type SearchParamsInit,
} from "@/lib/api/client";
import type {
  AdminListing,
  AdminStats,
  AdminUser,
  AdminUserRole,
  AuditLogRow,
  BulkDeleteListingsResult,
  BulkSendForReviewResult,
  FormatDescriptionRequest,
  FormatDescriptionResult,
  ImportCommitRequest,
  ImportCommitResult,
  ImportPreviewResult,
  ListingImportDetail,
  ListingImportSummary,
  AiQuotaResult,
  AiSettings,
  AiSettingsUpdate,
  AiTeamUsageRow,
  AiTestResult,
  ItemEnvelope,
  ListEnvelope,
  ListingCountryCount,
  ReviewCount,
  ReviewAction,
  ReviewItem,
  ReviewStatusFilter,
  SignedUpload,
  SubscriberRow,
  TestimonialAdmin,
  VisitorStats,
} from "@/lib/api/adminTypes";

/** An API error that also carries the response's `error.details`. */
export class AdminApiError extends ApiError {
  readonly details: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message, status, code);
    this.name = "AdminApiError";
    this.details = details;
  }
}

function buildUrl(path: string, searchParams?: SearchParamsInit): string {
  const base = getApiBaseUrl().replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${base}${cleanPath}`);
  if (searchParams) {
    for (const [key, value] of Object.entries(searchParams)) {
      if (value === undefined || value === null || value === "") continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

async function adminFetch<T>(
  path: string,
  token: string | null,
  init: RequestInit & { json?: unknown; searchParams?: SearchParamsInit } = {},
): Promise<T> {
  if (!token) {
    throw new ApiError("You must be signed in", 401, "UNAUTHORIZED");
  }
  const { json, searchParams, headers: hdr, ...rest } = init;
  const headers = new Headers(hdr);
  headers.set("Authorization", `Bearer ${token}`);
  if (json !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const res = await fetch(buildUrl(path, searchParams), {
    cache: "no-store",
    ...rest,
    headers,
    ...(json !== undefined ? { body: JSON.stringify(json) } : {}),
  });
  if (!res.ok) {
    let message = `Request failed: ${res.status}`;
    let code: string | undefined;
    let details: unknown;
    try {
      const body = (await res.json()) as {
        error?: { message?: string; code?: string; details?: unknown };
      };
      if (body?.error?.message) message = body.error.message;
      if (body?.error?.code) code = body.error.code;
      if (body?.error?.details) {
        details = body.error.details;
        console.error("API validation details:", body.error.details);
        message = `${message}: ${JSON.stringify(body.error.details)}`;
      }
    } catch {
      /* ignore */
    }
    throw new AdminApiError(message, res.status, code, details);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function adminGetMe(
  token: string | null,
): Promise<ItemEnvelope<AdminUser>> {
  return adminFetch<ItemEnvelope<AdminUser>>("/auth/me", token, {
    method: "GET",
  });
}

export async function adminGetStats(
  token: string | null,
): Promise<ItemEnvelope<AdminStats>> {
  return adminFetch<ItemEnvelope<AdminStats>>("/admin/stats", token, {
    method: "GET",
  });
}

/** Daily unique visitors by country over the last `days` UTC days (admin only). */
export async function adminGetVisitorStats(
  token: string | null,
  days: number,
): Promise<ItemEnvelope<VisitorStats>> {
  return adminFetch<ItemEnvelope<VisitorStats>>("/admin/stats/visitors", token, {
    method: "GET",
    searchParams: { days },
  });
}

/** Listing count per country, any status, desc by count (null = online). */
export async function adminGetListingCountries(
  token: string | null,
): Promise<ItemEnvelope<ListingCountryCount[]>> {
  return adminFetch<ItemEnvelope<ListingCountryCount[]>>(
    "/admin/listings/countries",
    token,
    { method: "GET" },
  );
}

export async function adminListListings(
  token: string | null,
  params: {
    status?: string;
    category?: string;
    q?: string;
    /** ISO-2 code, or "online" for listings with no country. */
    country?: string;
    /** "me" or a user id: listings that user submitted or authored. */
    addedBy?: string;
    /** "me" or a user id: listings that person reviewed / published (audit log). */
    reviewedBy?: string;
    /** Narrows `reviewedBy`; omitted = any of the three. */
    reviewAction?: ReviewAction;
    limit?: number;
    offset?: number;
  },
): Promise<ListEnvelope<AdminListing>> {
  const url = buildUrl("/admin/listings", params as SearchParamsInit);
  if (!token) throw new ApiError("You must be signed in", 401, "UNAUTHORIZED");
  const res = await fetch(url, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    let message = `Request failed: ${res.status}`;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body?.error?.message) message = body.error.message;
    } catch {
      /* ignore */
    }
    throw new ApiError(message, res.status);
  }
  return (await res.json()) as ListEnvelope<AdminListing>;
}

export async function adminGetListing(
  token: string | null,
  id: string,
): Promise<ItemEnvelope<AdminListing>> {
  return adminFetch<ItemEnvelope<AdminListing>>(
    `/admin/listings/${encodeURIComponent(id)}`,
    token,
    { method: "GET" },
  );
}

export async function adminCreateListing(
  token: string | null,
  body: Record<string, unknown>,
): Promise<ItemEnvelope<AdminListing>> {
  return adminFetch<ItemEnvelope<AdminListing>>("/admin/listings", token, {
    method: "POST",
    json: body,
  });
}

export async function adminUpdateListing(
  token: string | null,
  id: string,
  body: Record<string, unknown>,
): Promise<ItemEnvelope<AdminListing>> {
  return adminFetch<ItemEnvelope<AdminListing>>(
    `/admin/listings/${encodeURIComponent(id)}`,
    token,
    { method: "PATCH", json: body },
  );
}

export async function adminDeleteListing(
  token: string | null,
  id: string,
): Promise<void> {
  await adminFetch<undefined>(
    `/admin/listings/${encodeURIComponent(id)}`,
    token,
    { method: "DELETE" },
  );
}

export async function adminPublishListing(
  token: string | null,
  id: string,
): Promise<ItemEnvelope<AdminListing>> {
  return adminFetch<ItemEnvelope<AdminListing>>(
    `/admin/listings/${encodeURIComponent(id)}/publish`,
    token,
    { method: "POST" },
  );
}

export async function adminUnpublishListing(
  token: string | null,
  id: string,
): Promise<ItemEnvelope<AdminListing>> {
  return adminFetch<ItemEnvelope<AdminListing>>(
    `/admin/listings/${encodeURIComponent(id)}/unpublish`,
    token,
    { method: "POST" },
  );
}

export async function adminFormatListingDescription(
  token: string | null,
  body: FormatDescriptionRequest,
): Promise<ItemEnvelope<FormatDescriptionResult>> {
  return adminFetch<ItemEnvelope<FormatDescriptionResult>>(
    "/admin/listings/format-description",
    token,
    { method: "POST", json: body },
  );
}

export async function adminGetAiQuota(
  token: string | null,
): Promise<ItemEnvelope<AiQuotaResult>> {
  return adminFetch<ItemEnvelope<AiQuotaResult>>(
    "/admin/listings/ai-quota",
    token,
    { method: "GET" },
  );
}

/** Own Gemini key, routing and usage (admin + staff). */
export async function getMyAiSettings(
  token: string | null,
): Promise<ItemEnvelope<AiSettings>> {
  return adminFetch<ItemEnvelope<AiSettings>>("/me/ai-settings", token, {
    method: "GET",
  });
}

/**
 * Save/delete the own key and/or overrides. 400 `INVALID_AI_KEY` when Google
 * rejects the key; 503 `AI_KEYS_NOT_CONFIGURED` when the server cannot
 * encrypt keys.
 */
export async function updateMyAiSettings(
  token: string | null,
  body: AiSettingsUpdate,
): Promise<ItemEnvelope<AiSettings>> {
  return adminFetch<ItemEnvelope<AiSettings>>("/me/ai-settings", token, {
    method: "PUT",
    json: body,
  });
}

/** One tiny call on the first lite model with the active key. */
export async function testMyAiSettings(
  token: string | null,
): Promise<ItemEnvelope<AiTestResult>> {
  return adminFetch<ItemEnvelope<AiTestResult>>("/me/ai-settings/test", token, {
    method: "POST",
  });
}

/** Test the organization default key (admin only). */
export async function adminTestOrgAiSettings(
  token: string | null,
): Promise<ItemEnvelope<AiTestResult>> {
  return adminFetch<ItemEnvelope<AiTestResult>>("/admin/ai-settings/test", token, {
    method: "POST",
  });
}

/** Organization default key (admin only). */
export async function adminGetOrgAiSettings(
  token: string | null,
): Promise<ItemEnvelope<AiSettings>> {
  return adminFetch<ItemEnvelope<AiSettings>>("/admin/ai-settings", token, {
    method: "GET",
  });
}

export async function adminUpdateOrgAiSettings(
  token: string | null,
  body: AiSettingsUpdate,
): Promise<ItemEnvelope<AiSettings>> {
  return adminFetch<ItemEnvelope<AiSettings>>("/admin/ai-settings", token, {
    method: "PUT",
    json: body,
  });
}

/** Per-credential usage for a day (YYYY-MM-DD, America/Los_Angeles). */
export async function adminGetAiUsage(
  token: string | null,
  day?: string,
): Promise<ItemEnvelope<AiTeamUsageRow[]>> {
  return adminFetch<ItemEnvelope<AiTeamUsageRow[]>>("/admin/ai-usage", token, {
    method: "GET",
    searchParams: day ? { day } : undefined,
  });
}

export async function adminRequestListingImageUpload(
  token: string | null,
  filename: string,
  contentType: string,
): Promise<ItemEnvelope<SignedUpload>> {
  return adminFetch<ItemEnvelope<SignedUpload>>(
    "/admin/uploads/listing-image",
    token,
    { method: "POST", json: { filename, contentType } },
  );
}

export async function adminRequestTestimonialAvatarUpload(
  token: string | null,
  filename: string,
  contentType: string,
): Promise<ItemEnvelope<SignedUpload>> {
  return adminFetch<ItemEnvelope<SignedUpload>>(
    "/admin/uploads/testimonial-avatar",
    token,
    { method: "POST", json: { filename, contentType } },
  );
}

export async function adminListTestimonials(
  token: string | null,
): Promise<ItemEnvelope<TestimonialAdmin[]>> {
  return adminFetch<ItemEnvelope<TestimonialAdmin[]>>(
    "/admin/testimonials",
    token,
    { method: "GET" },
  );
}

export async function adminCreateTestimonial(
  token: string | null,
  body: Record<string, unknown>,
): Promise<ItemEnvelope<TestimonialAdmin>> {
  return adminFetch<ItemEnvelope<TestimonialAdmin>>(
    "/admin/testimonials",
    token,
    { method: "POST", json: body },
  );
}

export async function adminUpdateTestimonial(
  token: string | null,
  id: string,
  body: Record<string, unknown>,
): Promise<ItemEnvelope<TestimonialAdmin>> {
  return adminFetch<ItemEnvelope<TestimonialAdmin>>(
    `/admin/testimonials/${encodeURIComponent(id)}`,
    token,
    { method: "PATCH", json: body },
  );
}

export async function adminDeleteTestimonial(
  token: string | null,
  id: string,
): Promise<void> {
  await adminFetch<undefined>(
    `/admin/testimonials/${encodeURIComponent(id)}`,
    token,
    { method: "DELETE" },
  );
}

export async function adminListSubscribers(
  token: string | null,
  params: { status?: string; limit?: number; offset?: number },
): Promise<ListEnvelope<SubscriberRow>> {
  const url = buildUrl(
    "/admin/newsletter/subscribers",
    params as SearchParamsInit,
  );
  if (!token) throw new ApiError("You must be signed in", 401, "UNAUTHORIZED");
  const res = await fetch(url, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    let message = `Request failed: ${res.status}`;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body?.error?.message) message = body.error.message;
    } catch {
      /* ignore */
    }
    throw new ApiError(message, res.status);
  }
  return (await res.json()) as ListEnvelope<SubscriberRow>;
}

export async function adminBroadcastNewsletter(
  token: string | null,
  subject: string,
  html: string,
): Promise<ItemEnvelope<{ queued: boolean }>> {
  return adminFetch<ItemEnvelope<{ queued: boolean }>>(
    "/admin/newsletter/broadcast",
    token,
    { method: "POST", json: { subject, html } },
  );
}

export async function adminListUsers(
  token: string | null,
  params: {
    role?: string;
    q?: string;
    /** "added": most listings added first. "reviewed": most reviews first. */
    sort?: "added" | "reviewed";
    /** 1: only users who added at least one listing. */
    contributors?: 1;
    /** 1: only users who reviewed or published at least one listing. */
    reviewers?: 1;
    limit?: number;
    offset?: number;
  },
): Promise<ListEnvelope<AdminUser>> {
  const url = buildUrl("/admin/users", params as SearchParamsInit);
  if (!token) throw new ApiError("You must be signed in", 401, "UNAUTHORIZED");
  const res = await fetch(url, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    let message = `Request failed: ${res.status}`;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body?.error?.message) message = body.error.message;
    } catch {
      /* ignore */
    }
    throw new ApiError(message, res.status);
  }
  return (await res.json()) as ListEnvelope<AdminUser>;
}

/**
 * The signed-in admin / staff user's own review & publish counts. Returns
 * `{ data: UserReviewCounts }`; callers validate the shape (older API builds
 * 404 here).
 */
export async function getMyReviewStats(
  token: string | null,
): Promise<ItemEnvelope<unknown>> {
  return adminFetch<ItemEnvelope<unknown>>("/me/review-stats", token, {
    method: "GET",
  });
}

export async function adminUpdateUser(
  token: string | null,
  id: string,
  body: {
    role?: AdminUserRole;
    name?: string | null;
    email?: string;
  },
): Promise<ItemEnvelope<AdminUser>> {
  return adminFetch<ItemEnvelope<AdminUser>>(
    `/admin/users/${encodeURIComponent(id)}`,
    token,
    { method: "PATCH", json: body },
  );
}

export async function adminCreateUser(
  token: string | null,
  body: {
    email: string;
    name?: string;
    password: string;
    role: AdminUserRole;
  },
): Promise<ItemEnvelope<AdminUser>> {
  return adminFetch<ItemEnvelope<AdminUser>>("/admin/users", token, {
    method: "POST",
    json: body,
  });
}

export async function adminSetUserPassword(
  token: string | null,
  id: string,
  password: string,
): Promise<void> {
  await adminFetch<undefined>(
    `/admin/users/${encodeURIComponent(id)}/password`,
    token,
    { method: "POST", json: { password } },
  );
}

export async function adminDeleteUser(
  token: string | null,
  id: string,
): Promise<void> {
  await adminFetch<undefined>(`/admin/users/${encodeURIComponent(id)}`, token, {
    method: "DELETE",
  });
}

export async function adminListAuditLogs(
  token: string | null,
  params: {
    entityType?: string;
    entityId?: string;
    actorId?: string;
    from?: string;
    to?: string;
    limit?: number;
    offset?: number;
  },
): Promise<ListEnvelope<AuditLogRow>> {
  const url = buildUrl("/admin/audit-logs", params as SearchParamsInit);
  if (!token) throw new ApiError("You must be signed in", 401, "UNAUTHORIZED");
  const res = await fetch(url, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    let message = `Request failed: ${res.status}`;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body?.error?.message) message = body.error.message;
    } catch {
      /* ignore */
    }
    throw new ApiError(message, res.status);
  }
  return (await res.json()) as ListEnvelope<AuditLogRow>;
}

export async function adminListReview(
  token: string | null,
  params: { status?: ReviewStatusFilter; limit?: number; offset?: number },
): Promise<ListEnvelope<ReviewItem>> {
  return adminFetch<ListEnvelope<ReviewItem>>("/admin/review", token, {
    method: "GET",
    searchParams: params as SearchParamsInit,
  });
}

export async function adminGetReviewCount(
  token: string | null,
): Promise<ItemEnvelope<ReviewCount>> {
  return adminFetch<ItemEnvelope<ReviewCount>>("/admin/review/count", token, {
    method: "GET",
  });
}

export async function adminApproveSubmission(
  token: string | null,
  id: string,
  note?: string,
): Promise<ItemEnvelope<ReviewItem>> {
  const trimmed = note?.trim();
  return adminFetch<ItemEnvelope<ReviewItem>>(
    `/admin/review/${encodeURIComponent(id)}/approve`,
    token,
    { method: "POST", json: trimmed ? { note: trimmed } : {} },
  );
}

export async function adminRejectSubmission(
  token: string | null,
  id: string,
  note: string,
): Promise<ItemEnvelope<ReviewItem>> {
  return adminFetch<ItemEnvelope<ReviewItem>>(
    `/admin/review/${encodeURIComponent(id)}/reject`,
    token,
    { method: "POST", json: { note: note.trim() } },
  );
}

export async function adminSetUserAutoApprove(
  token: string | null,
  id: string,
  autoApproveSubmissions: boolean,
): Promise<ItemEnvelope<AdminUser>> {
  return adminFetch<ItemEnvelope<AdminUser>>(
    `/admin/users/${encodeURIComponent(id)}/auto-approve`,
    token,
    { method: "PATCH", json: { autoApproveSubmissions } },
  );
}

/**
 * Pending/Rejected → In review (or straight to Published for auto-approved
 * users). 422 `INCOMPLETE_LISTING` carries the missing field names in
 * `AdminApiError.details`.
 */
export async function adminSendListingForReview(
  token: string | null,
  id: string,
  note?: string,
): Promise<ItemEnvelope<AdminListing>> {
  const trimmed = note?.trim();
  return adminFetch<ItemEnvelope<AdminListing>>(
    `/admin/listings/${encodeURIComponent(id)}/send-for-review`,
    token,
    { method: "POST", json: trimmed ? { note: trimmed } : {} },
  );
}

/** Delete up to 200 listings; partial success comes back as HTTP 200. */
export async function adminBulkDeleteListings(
  token: string | null,
  ids: string[],
): Promise<ItemEnvelope<BulkDeleteListingsResult>> {
  return adminFetch<ItemEnvelope<BulkDeleteListingsResult>>(
    "/admin/listings/bulk/delete",
    token,
    { method: "POST", json: { ids } },
  );
}

/**
 * Send up to 200 Pending/Rejected listings for review (auto-approved owners
 * go straight to Published). Partial success comes back as HTTP 200.
 */
export async function adminBulkSendForReview(
  token: string | null,
  ids: string[],
  note?: string,
): Promise<ItemEnvelope<BulkSendForReviewResult>> {
  const trimmed = note?.trim();
  return adminFetch<ItemEnvelope<BulkSendForReviewResult>>(
    "/admin/listings/bulk/send-for-review",
    token,
    { method: "POST", json: trimmed ? { ids, note: trimmed } : { ids } },
  );
}

/** PUT file to Supabase signed upload URL (not the API). */
export async function uploadToSignedUrl(
  uploadUrl: string,
  token: string,
  file: File,
  contentType: string,
): Promise<void> {
  // Supabase signed upload URLs require the token as a query parameter.
  const url = new URL(uploadUrl);
  if (token && !url.searchParams.has("token")) {
    url.searchParams.set("token", token);
  }
  const res = await fetch(url.toString(), {
    method: "PUT",
    body: file,
    headers: { "Content-Type": contentType },
  });
  if (!res.ok) {
    throw new ApiError(`Upload failed: ${res.status}`, res.status);
  }
}

/* ---------- CSV import ---------- */

/** Parse + validate a CSV without writing anything. */
export async function adminImportPreview(
  token: string | null,
  csv: string,
): Promise<ItemEnvelope<ImportPreviewResult>> {
  return adminFetch<ItemEnvelope<ImportPreviewResult>>(
    "/admin/listings/import/preview",
    token,
    { method: "POST", json: { csv } },
  );
}

/** Re-validate on the server and create the importable rows. */
export async function adminImportCommit(
  token: string | null,
  body: ImportCommitRequest,
): Promise<ItemEnvelope<ImportCommitResult>> {
  return adminFetch<ItemEnvelope<ImportCommitResult>>(
    "/admin/listings/import/commit",
    token,
    { method: "POST", json: body },
  );
}

/** Fetch the CSV template with the auth token and save it as a file. */
export async function adminDownloadImportTemplate(
  token: string | null,
): Promise<void> {
  if (!token) {
    throw new ApiError("You must be signed in", 401, "UNAUTHORIZED");
  }
  const res = await fetch(buildUrl("/admin/listings/import/template"), {
    method: "GET",
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    let message = `Request failed: ${res.status}`;
    let code: string | undefined;
    try {
      const body = (await res.json()) as {
        error?: { message?: string; code?: string };
      };
      if (body?.error?.message) message = body.error.message;
      if (body?.error?.code) code = body.error.code;
    } catch {
      /* ignore */
    }
    throw new AdminApiError(message, res.status, code);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = "kytalist-import-template.csv";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    // Give the browser a tick to start the download before revoking.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/* ---------- CSV import history ---------- */

/** Committed imports, newest first. Staff only see their own. */
export async function adminListImports(
  token: string | null,
  params: { limit?: number; offset?: number } = {},
): Promise<ListEnvelope<ListingImportSummary>> {
  return adminFetch<ListEnvelope<ListingImportSummary>>(
    "/admin/listings/imports",
    token,
    { method: "GET", searchParams: { limit: params.limit, offset: params.offset } },
  );
}

/** One import with its result and the current state of its listings. */
export async function adminGetImport(
  token: string | null,
  id: string,
): Promise<ItemEnvelope<ListingImportDetail>> {
  return adminFetch<ItemEnvelope<ListingImportDetail>>(
    `/admin/listings/imports/${encodeURIComponent(id)}`,
    token,
    { method: "GET" },
  );
}

/** Fetch an import's original CSV with the auth token and save it. */
export async function adminDownloadImportCsv(
  token: string | null,
  id: string,
  fileName: string,
): Promise<void> {
  if (!token) {
    throw new ApiError("You must be signed in", 401, "UNAUTHORIZED");
  }
  const res = await fetch(
    buildUrl(`/admin/listings/imports/${encodeURIComponent(id)}/csv`),
    {
      method: "GET",
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!res.ok) {
    let message = `Request failed: ${res.status}`;
    let code: string | undefined;
    try {
      const body = (await res.json()) as {
        error?: { message?: string; code?: string };
      };
      if (body?.error?.message) message = body.error.message;
      if (body?.error?.code) code = body.error.code;
    } catch {
      /* ignore */
    }
    throw new AdminApiError(message, res.status, code);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName || "import.csv";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
