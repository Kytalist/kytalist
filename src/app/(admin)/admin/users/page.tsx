"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, Suspense, useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  FilePlus2,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  adminCreateUser,
  adminDeleteUser,
  adminListUsers,
  adminSetUserAutoApprove,
  adminSetUserPassword,
  adminUpdateUser,
} from "@/lib/api/adminApi";
import { ContributionChips } from "@/components/admin/ContributionChips";
import { ReviewChips } from "@/components/admin/ReviewChips";
import { Switch } from "@/components/admin/Switch";
import { formatShortDate } from "@/lib/admin/attribution";
import {
  addedByListingsHref,
  listingCountsOf,
} from "@/lib/admin/contributors";
import { formatAdminDateTime } from "@/lib/admin/listingStatus";
import {
  publishedTitle,
  reviewCountsOf,
  reviewedByListingsHref,
} from "@/lib/admin/reviewers";
import type { AdminUser, AdminUserRole } from "@/lib/api/adminTypes";
import { ApiError } from "@/lib/api/client";
import { getSupabaseAccessToken } from "@/lib/supabase/client";
import { deriveInitials, deriveLogoStyle } from "@/lib/visual";

const limit = 25;
const MIN_PASSWORD = 8;

const emptyForm = {
  email: "",
  name: "",
  password: "",
  role: "staff" as AdminUserRole,
};

const roleBadge: Record<AdminUserRole, string> = {
  admin: "bg-[#0B4650] text-white",
  staff: "bg-[#A3E4D7] text-[#0B4650]",
  user: "bg-[#0B4650]/8 text-[#0B4650]/75",
};

const roleFilters: { value: string; label: string }[] = [
  { value: "", label: "All" },
  { value: "user", label: "Users" },
  { value: "staff", label: "Staff" },
  { value: "admin", label: "Admins" },
];

const sortOptions: { value: string; label: string }[] = [
  { value: "", label: "Newest" },
  { value: "added", label: "Most added" },
  { value: "reviewed", label: "Most reviewed" },
];

const inputClass =
  "rounded-xl border border-[#0B4650]/15 bg-white px-3.5 py-2.5 text-sm font-medium text-[#0B4650] outline-none transition-colors placeholder:text-[#0B4650]/35 focus:border-[#0B4650]/35 focus:ring-4 focus:ring-[#0B4650]/5";

const pillInputClass =
  "min-w-[180px] flex-1 rounded-full border border-[#0B4650]/15 bg-white px-4 py-2.5 text-sm font-medium text-[#0B4650] outline-none transition-colors placeholder:text-[#0B4650]/35 focus:border-[#0B4650]/35 focus:ring-4 focus:ring-[#0B4650]/5";

function formatJoined(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function pickValue(
  value: string | null,
  options: { value: string }[],
): string {
  return value && options.some((o) => o.value === value) ? value : "";
}

/**
 * Listings this user added: total, per-status chips and when they last added
 * one. Every number links to the listings page filtered to them. Renders "—"
 * when the API does not send counts (older builds).
 */
function ContributionsCell({ row }: { row: AdminUser }) {
  const c = listingCountsOf(row);
  if (!c) {
    return <span className="text-xs font-medium text-[#0B4650]/40">—</span>;
  }
  if (c.total === 0) {
    return (
      <span className="text-xs font-medium text-[#0B4650]/45">
        None added
      </span>
    );
  }
  const last = formatShortDate(c.lastAddedAt);
  return (
    <div className="min-w-[210px] space-y-1.5">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <Link
          href={addedByListingsHref(row.id)}
          className="text-sm font-bold text-[#0B4650] hover:underline focus-visible:outline-2 focus-visible:outline-[#0B4650]"
        >
          {c.total} added
        </Link>
        {last ? (
          <span
            className="text-[11px] font-medium text-[#0B4650]/50"
            title={formatAdminDateTime(c.lastAddedAt) ?? undefined}
          >
            Last {last}
            {c.last30Days > 0 ? ` · ${c.last30Days} in 30 days` : ""}
          </span>
        ) : null}
      </div>
      <ContributionChips counts={c} userId={row.id} />
    </div>
  );
}

/**
 * Review & publish actions this user took (from the audit log): totals,
 * per-action chips, the last 30 days and their latest review. Every number
 * links to the listings page filtered to them. Renders "—" when the API does
 * not send counts (older builds).
 */
function ReviewsCell({ row }: { row: AdminUser }) {
  const c = reviewCountsOf(row);
  if (!c) {
    return <span className="text-xs font-medium text-[#0B4650]/40">—</span>;
  }
  if (c.reviewed === 0 && c.published === 0) {
    return (
      <span className="text-xs font-medium text-[#0B4650]/45">No reviews</span>
    );
  }
  const last = formatShortDate(c.lastReviewedAt);
  const recent = c.last30Days.reviewed + c.last30Days.published;
  return (
    <div className="min-w-[220px] space-y-1.5">
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-sm font-bold text-[#0B4650]">
        <Link
          href={reviewedByListingsHref(row.id)}
          className="hover:underline focus-visible:outline-2 focus-visible:outline-[#0B4650]"
        >
          {c.reviewed} reviewed
        </Link>
        <span aria-hidden className="text-[#0B4650]/35">
          ·
        </span>
        <Link
          href={reviewedByListingsHref(row.id, "published")}
          title={publishedTitle(c)}
          className="hover:underline focus-visible:outline-2 focus-visible:outline-[#0B4650]"
        >
          {c.published} published
        </Link>
      </div>
      <ReviewChips counts={c} userId={row.id} />
      {recent > 0 || last ? (
        <p className="text-[11px] font-medium text-[#0B4650]/50">
          {recent > 0 ? (
            <span
              title={`Last 30 days: ${c.last30Days.reviewed} reviewed, ${c.last30Days.published} published`}
            >
              {c.last30Days.reviewed} reviewed · {c.last30Days.published}{" "}
              published in 30 days
            </span>
          ) : null}
          {recent > 0 && last ? " · " : null}
          {last ? (
            <span title={formatAdminDateTime(c.lastReviewedAt) ?? undefined}>
              Last {last}
            </span>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm font-medium text-[#0B4650]/70">Loading…</p>
      }
    >
      <UsersTable />
    </Suspense>
  );
}

function UsersTable() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Filters live in the URL so they survive reloads, back/forward and links.
  const role = pickValue(searchParams.get("role"), roleFilters);
  const q = searchParams.get("q")?.trim() ?? "";
  const contributorsOnly = searchParams.get("contributors") === "1";
  const reviewersOnly = searchParams.get("reviewers") === "1";
  const sort = pickValue(searchParams.get("sort"), sortOptions);

  const [rows, setRows] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  // Pagination resets whenever the filter set changes.
  const filterKey = `${role}|${q}|${contributorsOnly ? 1 : 0}|${reviewersOnly ? 1 : 0}|${sort}`;
  const [page, setPage] = useState({ key: filterKey, offset: 0 });
  const offset = page.key === filterKey ? page.offset : 0;
  const setOffset = (next: number | ((o: number) => number)) =>
    setPage((p) => {
      const current = p.key === filterKey ? p.offset : 0;
      return {
        key: filterKey,
        offset: typeof next === "function" ? next(current) : next,
      };
    });
  const [qDraft, setQDraft] = useState(q);
  const [syncedQ, setSyncedQ] = useState(q);
  if (syncedQ !== q) {
    // The URL changed underneath us (back/forward): mirror it.
    setSyncedQ(q);
    setQDraft(q);
  }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [creating, setCreating] = useState(false);
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  const [passwordFor, setPasswordFor] = useState<AdminUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [editFor, setEditFor] = useState<AdminUser | null>(null);
  const [editForm, setEditForm] = useState({ name: "", email: "" });
  const [savingEdit, setSavingEdit] = useState(false);

  function updateQuery(patch: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const qs = next.toString();
    router.replace(qs ? `/admin/users?${qs}` : "/admin/users", {
      scroll: false,
    });
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getSupabaseAccessToken();
      const [res, all, admins, staff, users] = await Promise.all([
        adminListUsers(token, {
          ...(role ? { role } : {}),
          ...(q ? { q } : {}),
          ...(contributorsOnly ? { contributors: 1 as const } : {}),
          ...(reviewersOnly ? { reviewers: 1 as const } : {}),
          ...(sort === "added" || sort === "reviewed" ? { sort } : {}),
          limit,
          offset,
        }),
        adminListUsers(token, { limit: 1 }),
        adminListUsers(token, { role: "admin", limit: 1 }),
        adminListUsers(token, { role: "staff", limit: 1 }),
        adminListUsers(token, { role: "user", limit: 1 }),
      ]);
      setRows(res.data);
      setTotal(res.meta.total);
      setCounts({
        all: all.meta.total,
        admin: admins.meta.total,
        staff: staff.meta.total,
        user: users.meta.total,
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [role, q, contributorsOnly, reviewersOnly, sort, offset]);

  useEffect(() => {
    load();
  }, [load]);

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    updateQuery({ q: qDraft.trim() || null });
  }

  async function saveRole(id: string, nextRole: AdminUserRole) {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const token = await getSupabaseAccessToken();
      await adminUpdateUser(token, id, { role: nextRole });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleAutoApprove(row: AdminUser) {
    const next = !row.autoApproveSubmissions;
    setBusyId(row.id);
    setError(null);
    setNotice(null);
    // Optimistic: flip now, roll back if the API refuses.
    setRows((prev) =>
      prev.map((r) =>
        r.id === row.id ? { ...r, autoApproveSubmissions: next } : r,
      ),
    );
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminSetUserAutoApprove(token, row.id, next);
      setRows((prev) =>
        prev.map((r) => (r.id === row.id ? { ...r, ...res.data } : r)),
      );
      setNotice(
        next
          ? `Submissions from ${row.email} will now go live without review.`
          : `Submissions from ${row.email} will now wait for review.`,
      );
    } catch (err) {
      setRows((prev) =>
        prev.map((r) =>
          r.id === row.id
            ? { ...r, autoApproveSubmissions: row.autoApproveSubmissions }
            : r,
        ),
      );
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not update auto-approve setting",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function removeUser(id: string, email: string) {
    if (
      !globalThis.confirm(
        `Permanently delete user ${email}? This cannot be undone.`,
      )
    ) {
      return;
    }
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const token = await getSupabaseAccessToken();
      await adminDeleteUser(token, id);
      setNotice(`Deleted ${email}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const token = await getSupabaseAccessToken();
      const name = form.name.trim();
      const created = await adminCreateUser(token, {
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        ...(name ? { name } : {}),
      });
      setNotice(`Created ${created.data.email} as ${created.data.role}.`);
      setForm(emptyForm);
      setShowCreate(false);
      setShowCreatePassword(false);
      setOffset(0);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create user");
    } finally {
      setCreating(false);
    }
  }

  async function onEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editFor) return;
    setSavingEdit(true);
    setError(null);
    setNotice(null);
    try {
      const token = await getSupabaseAccessToken();
      const name = editForm.name.trim();
      await adminUpdateUser(token, editFor.id, {
        name: name || null,
        email: editForm.email.trim(),
      });
      setNotice(`Updated ${editForm.email.trim()}.`);
      setEditFor(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save changes");
    } finally {
      setSavingEdit(false);
    }
  }

  async function onSetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!passwordFor) return;
    setSavingPassword(true);
    setError(null);
    setNotice(null);
    try {
      const token = await getSupabaseAccessToken();
      await adminSetUserPassword(token, passwordFor.id, newPassword);
      setNotice(`Password updated for ${passwordFor.email}.`);
      setPasswordFor(null);
      setNewPassword("");
      setShowNewPassword(false);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not update password",
      );
    } finally {
      setSavingPassword(false);
    }
  }

  // Older API builds send no per-user counts: hide the controls that depend
  // on them (unless one is already on, so it can be switched off).
  const countsMissing =
    rows.length > 0 && !rows.some((r) => listingCountsOf(r) !== null);
  const showContributionControls =
    !countsMissing || contributorsOnly || sort === "added";
  const reviewCountsMissing =
    rows.length > 0 && !rows.some((r) => reviewCountsOf(r) !== null);
  const showReviewControls =
    !reviewCountsMissing || reviewersOnly || sort === "reviewed";
  // Only offer sorts the API can back (keep the current one selectable).
  const visibleSortOptions = sortOptions.filter(
    (o) =>
      o.value === "" ||
      o.value === sort ||
      (o.value === "added" ? showContributionControls : showReviewControls),
  );

  const stats = [
    {
      label: "Total users",
      value: counts["all"],
      icon: Users,
      tile: "bg-[#0B4650] text-white",
    },
    {
      label: "Admins",
      value: counts["admin"],
      icon: ShieldCheck,
      tile: "bg-[#F28F6B]/20 text-[#B4532A]",
    },
    {
      label: "Staff",
      value: counts["staff"],
      icon: BadgeCheck,
      tile: "bg-[#A3E4D7]/50 text-[#0B4650]",
    },
    {
      label: "Users",
      value: counts["user"],
      icon: Users,
      tile: "bg-[#0B4650]/8 text-[#0B4650]",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4650]/45">
            Team
          </p>
          <h1 className="font-display text-2xl font-bold text-[#0B4650]">
            Users
          </h1>
          <p className="mt-1 max-w-xl text-sm text-[#0B4650]/65">
            Add staff, set passwords, and manage roles. Staff can only manage
            listings. Auto-approve lets a staff or admin account&rsquo;s
            extension submissions skip review.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowCreate((v) => !v);
            setShowCreatePassword(false);
            setError(null);
          }}
          className="inline-flex items-center gap-2 rounded-full bg-[#0B4650] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#062E35]"
        >
          {showCreate ? (
            <X className="h-4 w-4" aria-hidden />
          ) : (
            <UserPlus className="h-4 w-4" aria-hidden />
          )}
          {showCreate ? "Close" : "Add user"}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, tile }) => (
          <div
            key={label}
            className="flex items-center gap-4 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-[#0B4650]/8"
          >
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${tile}`}
            >
              <Icon className="h-4.5 w-4.5" aria-hidden />
            </span>
            <div>
              <p className="text-xs font-semibold text-[#0B4650]/55">{label}</p>
              <p className="font-display text-xl font-bold text-[#0B4650]">
                {value ?? "—"}
              </p>
            </div>
          </div>
        ))}
      </div>

      {showCreate ? (
        <form
          onSubmit={onCreate}
          className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-[#0B4650]/8 md:p-6"
        >
          <h2 className="font-display text-base font-bold text-[#0B4650]">
            New user
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#0B4650]/70">
              Email
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#0B4650]/70">
              Name <span className="font-medium text-[#0B4650]/45">(optional)</span>
              <input
                value={form.name}
                maxLength={120}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputClass}
              />
            </label>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-user-password"
                className="text-xs font-semibold text-[#0B4650]/70"
              >
                Password
              </label>
              <span className="relative block">
                <input
                  id="new-user-password"
                  type={showCreatePassword ? "text" : "password"}
                  required
                  minLength={MIN_PASSWORD}
                  maxLength={72}
                  autoComplete="new-password"
                  placeholder={`At least ${MIN_PASSWORD} characters`}
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  className={`${inputClass} w-full pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePassword((v) => !v)}
                  aria-label={
                    showCreatePassword ? "Hide password" : "Show password"
                  }
                  title={showCreatePassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-[#0B4650]/45 transition-colors hover:bg-[#0B4650]/8 hover:text-[#0B4650]"
                >
                  {showCreatePassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden />
                  )}
                </button>
              </span>
            </div>
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#0B4650]/70">
              Role
              <select
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as AdminUserRole })
                }
                className={inputClass}
              >
                <option value="staff">Staff (listings & review)</option>
                <option value="admin">Admin</option>
                <option value="user">User</option>
              </select>
            </label>
          </div>
          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="rounded-full bg-[#0B4650] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#062E35] disabled:opacity-60"
            >
              {creating ? "Creating…" : "Create user"}
            </button>
          </div>
        </form>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <form
          onSubmit={onSearch}
          className="relative flex min-w-[220px] flex-1 items-center"
        >
          <Search
            className="pointer-events-none absolute left-4 h-4 w-4 text-[#0B4650]/40"
            aria-hidden
          />
          <input
            value={qDraft}
            onChange={(e) => setQDraft(e.target.value)}
            placeholder="Search by email or name"
            aria-label="Search users"
            className={`${pillInputClass} pl-11`}
          />
        </form>
        <div
          role="group"
          aria-label="Filter by role"
          className="flex items-center gap-1 rounded-full bg-white/80 p-1 ring-1 ring-[#0B4650]/10"
        >
          {roleFilters.map((f) => {
            const active = role === f.value;
            return (
              <button
                key={f.label}
                type="button"
                aria-pressed={active}
                onClick={() => updateQuery({ role: f.value || null })}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? "bg-[#0B4650] text-white shadow-sm"
                    : "text-[#0B4650]/70 hover:bg-white hover:text-[#0B4650]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
        {showContributionControls ? (
          <button
            type="button"
            aria-pressed={contributorsOnly}
            title="Only users who added at least one listing"
            onClick={() =>
              updateQuery({ contributors: contributorsOnly ? null : "1" })
            }
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold ring-1 transition-colors ${
              contributorsOnly
                ? "bg-[#0B4650] text-white shadow-sm ring-[#0B4650]"
                : "bg-white/80 text-[#0B4650]/70 ring-[#0B4650]/10 hover:bg-white hover:text-[#0B4650]"
            }`}
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden />
            Contributors only
          </button>
        ) : null}
        {showReviewControls ? (
          <button
            type="button"
            aria-pressed={reviewersOnly}
            title="Only users who reviewed or published at least one listing"
            onClick={() =>
              updateQuery({ reviewers: reviewersOnly ? null : "1" })
            }
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold ring-1 transition-colors ${
              reviewersOnly
                ? "bg-[#0B4650] text-white shadow-sm ring-[#0B4650]"
                : "bg-white/80 text-[#0B4650]/70 ring-[#0B4650]/10 hover:bg-white hover:text-[#0B4650]"
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden />
            Reviewers only
          </button>
        ) : null}
        {visibleSortOptions.length > 1 ? (
          <>
            <label className="sr-only" htmlFor="users-sort">
              Sort users
            </label>
            <select
              id="users-sort"
              value={sort}
              onChange={(e) => updateQuery({ sort: e.target.value || null })}
              className={`${inputClass} cursor-pointer rounded-full py-2`}
            >
              {visibleSortOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  Sort by: {o.label}
                </option>
              ))}
            </select>
          </>
        ) : null}
      </div>

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl bg-[#A3E4D7]/35 px-4 py-3 text-sm font-semibold text-[#0B4650]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0B8A6B]" aria-hidden />
          {notice}
        </div>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl bg-[#FFE4C4]/70 px-4 py-3 text-sm font-semibold text-[#8C3F24]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
          {error}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-[#0B4650]/8">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1220px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#0B4650]/8 bg-[#F9F8F6]/70 text-[11px] font-bold uppercase tracking-wider text-[#0B4650]/50">
                <th className="px-5 py-3.5">User</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Contributions</th>
                <th className="px-5 py-3.5">Reviews</th>
                <th className="px-5 py-3.5">Submissions</th>
                <th className="px-5 py-3.5">Joined</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <tr key={`skeleton-${i}`} className="border-b border-[#0B4650]/5">
                      <td colSpan={7} className="px-5 py-3">
                        <div className="h-9 animate-pulse rounded-xl bg-[#0B4650]/5" />
                      </td>
                    </tr>
                  ))
                : null}

              {!loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-14 text-center">
                    <Users
                      className="mx-auto h-8 w-8 text-[#0B4650]/25"
                      aria-hidden
                    />
                    <p className="mt-3 text-sm font-semibold text-[#0B4650]/70">
                      {contributorsOnly && reviewersOnly
                        ? "No users have both added and reviewed listings yet."
                        : contributorsOnly
                          ? "No users have added listings yet."
                          : reviewersOnly
                            ? "No users have reviewed or published listings yet."
                            : "No users match these filters."}
                    </p>
                  </td>
                </tr>
              ) : null}

              {!loading
                ? rows.map((row) => {
                    const logo = deriveLogoStyle(row.id);
                    const busy = busyId === row.id;
                    return (
                      <Fragment key={row.id}>
                        <tr className="border-b border-[#0B4650]/5 transition-colors hover:bg-[#F9F8F6]/60">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <span
                                aria-hidden
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold ${logo.tint} ${logo.text}`}
                              >
                                {deriveInitials(row.name || row.email, 2)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[#0B4650]">
                                  {row.name ?? "No name"}
                                </p>
                                <p className="truncate text-xs text-[#0B4650]/60">
                                  {row.email}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <label className="sr-only" htmlFor={`role-${row.id}`}>
                              Role for {row.email}
                            </label>
                            <select
                              id={`role-${row.id}`}
                              value={row.role}
                              disabled={busy}
                              onChange={(e) =>
                                saveRole(row.id, e.target.value as AdminUserRole)
                              }
                              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold capitalize outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-[#0B4650]/30 disabled:opacity-50 ${roleBadge[row.role]}`}
                            >
                              <option value="user">User</option>
                              <option value="staff">Staff</option>
                              <option value="admin">Admin</option>
                            </select>
                          </td>
                          <td className="px-5 py-3.5">
                            <ContributionsCell row={row} />
                          </td>
                          <td className="px-5 py-3.5">
                            <ReviewsCell row={row} />
                          </td>
                          <td className="px-5 py-3.5">
                            {row.role === "staff" || row.role === "admin" ? (
                              <Switch
                                checked={Boolean(row.autoApproveSubmissions)}
                                disabled={busy}
                                onChange={() => toggleAutoApprove(row)}
                                label="Auto-approve"
                                description={
                                  row.autoApproveSubmissions
                                    ? "Goes live immediately"
                                    : "Needs review"
                                }
                              />
                            ) : (
                              <span
                                className="text-xs font-medium text-[#0B4650]/40"
                                title="Only staff and admins can submit events"
                              >
                                —
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs font-medium text-[#0B4650]/60">
                            {formatJoined(row.createdAt)}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setEditFor(row);
                                  setEditForm({
                                    name: row.name ?? "",
                                    email: row.email,
                                  });
                                  setPasswordFor(null);
                                  setError(null);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#0B4650]/75 transition-colors hover:bg-[#0B4650]/8 hover:text-[#0B4650] disabled:opacity-50"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden />
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setPasswordFor(row);
                                  setNewPassword("");
                                  setShowNewPassword(false);
                                  setEditFor(null);
                                  setError(null);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#0B4650]/75 transition-colors hover:bg-[#0B4650]/8 hover:text-[#0B4650] disabled:opacity-50"
                              >
                                <KeyRound className="h-3.5 w-3.5" aria-hidden />
                                Password
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => removeUser(row.id, row.email)}
                                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#B4532A] transition-colors hover:bg-[#F28F6B]/15 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>

                        {editFor?.id === row.id ? (
                          <tr className="border-b border-[#0B4650]/5 bg-[#F9F8F6]/70">
                            <td colSpan={7} className="px-5 py-4">
                              <form
                                onSubmit={onEdit}
                                className="flex flex-wrap items-center gap-3"
                              >
                                <label className="sr-only" htmlFor={`name-${row.id}`}>
                                  Name for {row.email}
                                </label>
                                <input
                                  id={`name-${row.id}`}
                                  placeholder="Name"
                                  maxLength={120}
                                  value={editForm.name}
                                  onChange={(e) =>
                                    setEditForm({ ...editForm, name: e.target.value })
                                  }
                                  className={pillInputClass}
                                />
                                <label className="sr-only" htmlFor={`email-${row.id}`}>
                                  Email for {row.email}
                                </label>
                                <input
                                  id={`email-${row.id}`}
                                  type="email"
                                  required
                                  placeholder="Email"
                                  value={editForm.email}
                                  onChange={(e) =>
                                    setEditForm({ ...editForm, email: e.target.value })
                                  }
                                  className={pillInputClass}
                                />
                                <button
                                  type="submit"
                                  disabled={savingEdit}
                                  className="rounded-full bg-[#0B4650] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#062E35] disabled:opacity-60"
                                >
                                  {savingEdit ? "Saving…" : "Save changes"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditFor(null)}
                                  className="rounded-full px-3 py-2 text-xs font-semibold text-[#0B4650]/70 hover:bg-[#0B4650]/8"
                                >
                                  Cancel
                                </button>
                              </form>
                            </td>
                          </tr>
                        ) : null}

                        {passwordFor?.id === row.id ? (
                          <tr className="border-b border-[#0B4650]/5 bg-[#F9F8F6]/70">
                            <td colSpan={7} className="px-5 py-4">
                              <form
                                onSubmit={onSetPassword}
                                className="flex flex-wrap items-center gap-3"
                              >
                                <label className="sr-only" htmlFor={`pw-${row.id}`}>
                                  New password for {row.email}
                                </label>
                                <div className="relative min-w-[220px] flex-1">
                                  <input
                                    id={`pw-${row.id}`}
                                    type={showNewPassword ? "text" : "password"}
                                    required
                                    minLength={MIN_PASSWORD}
                                    maxLength={72}
                                    autoComplete="new-password"
                                    autoFocus
                                    placeholder={`New password (at least ${MIN_PASSWORD} characters)`}
                                    value={newPassword}
                                    onChange={(e) =>
                                      setNewPassword(e.target.value)
                                    }
                                    className={`${pillInputClass} w-full pr-11`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowNewPassword((v) => !v)}
                                    aria-label={
                                      showNewPassword
                                        ? "Hide password"
                                        : "Show password"
                                    }
                                    title={
                                      showNewPassword
                                        ? "Hide password"
                                        : "Show password"
                                    }
                                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-[#0B4650]/45 transition-colors hover:bg-[#0B4650]/8 hover:text-[#0B4650]"
                                  >
                                    {showNewPassword ? (
                                      <EyeOff
                                        className="h-4 w-4"
                                        aria-hidden
                                      />
                                    ) : (
                                      <Eye className="h-4 w-4" aria-hidden />
                                    )}
                                  </button>
                                </div>
                                <button
                                  type="submit"
                                  disabled={savingPassword}
                                  className="rounded-full bg-[#0B4650] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#062E35] disabled:opacity-60"
                                >
                                  {savingPassword ? "Saving…" : "Save password"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPasswordFor(null);
                                    setNewPassword("");
                                    setShowNewPassword(false);
                                  }}
                                  className="rounded-full px-3 py-2 text-xs font-semibold text-[#0B4650]/70 hover:bg-[#0B4650]/8"
                                >
                                  Cancel
                                </button>
                              </form>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })
                : null}
            </tbody>
          </table>
        </div>
      </div>

      {total > limit ? (
        <div className="flex items-center justify-between gap-4 text-sm font-semibold text-[#0B4650]">
          <button
            type="button"
            disabled={offset === 0}
            onClick={() => setOffset((o) => Math.max(0, o - limit))}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 shadow-sm ring-1 ring-[#0B4650]/10 transition-colors hover:bg-[#F9F8F6] disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            Previous
          </button>
          <span className="text-xs text-[#0B4650]/60">
            {offset + 1}–{Math.min(offset + limit, total)} of {total}
          </span>
          <button
            type="button"
            disabled={offset + limit >= total}
            onClick={() => setOffset((o) => o + limit)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 shadow-sm ring-1 ring-[#0B4650]/10 transition-colors hover:bg-[#F9F8F6] disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </div>
  );
}
