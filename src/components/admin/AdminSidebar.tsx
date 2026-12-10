"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bot,
  ExternalLink,
  Inbox,
  LayoutDashboard,
  ListOrdered,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useAdminRole } from "./AdminRoleContext";
import { usePendingReviewCount } from "./usePendingReviewCount";

const REVIEW_HREF = "/admin/review";
const AI_SETTINGS_HREF = "/admin/ai-settings";
/** The only sections staff can open (mirrors the AdminShell route guard). */
const STAFF_HREFS: readonly string[] = ["/admin/listings", "/admin/review", AI_SETTINGS_HREF];

const links = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/listings", label: "Listings", icon: ListOrdered },
  { href: REVIEW_HREF, label: "Review", icon: Inbox },
  { href: "/admin/testimonials", label: "Testimonials", icon: Sparkles },
  { href: "/admin/newsletter", label: "Newsletter", icon: Mail },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/audit", label: "Audit log", icon: ScrollText },
  { href: AI_SETTINGS_HREF, label: "AI settings", icon: Bot },
] as const;

type AdminSidebarProps = {
  /** Desktop: icon-only rail instead of the full sidebar. */
  collapsed: boolean;
  /** Mobile: slide-over drawer visibility. */
  mobileOpen: boolean;
  onToggleCollapsed: () => void;
  onCloseMobile: () => void;
};

export function AdminSidebar({
  collapsed,
  mobileOpen,
  onToggleCollapsed,
  onCloseMobile,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const role = useAdminRole();
  // Admins and staff both review submissions, so both see the item and badge.
  const pendingCount = usePendingReviewCount(role === "admin" || role === "staff");
  const visibleLinks =
    role === "staff"
      ? links.filter((link) => STAFF_HREFS.includes(link.href))
      : links;

  return (
    <>
      {/* Mobile scrim */}
      <button
        type="button"
        aria-label="Close navigation"
        aria-hidden={!mobileOpen}
        tabIndex={mobileOpen ? 0 : -1}
        onClick={onCloseMobile}
        className={`fixed inset-0 z-40 cursor-default bg-[#0B4650]/25 backdrop-blur-[1px] transition-opacity duration-200 md:hidden ${
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        id="admin-sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-[#0B4650]/10 bg-white/95 px-3 py-6 backdrop-blur-md transition-[width,transform,visibility] duration-200 ease-out md:relative md:z-30 md:h-full md:translate-x-0 md:visible md:bg-white/80 ${
          collapsed ? "md:w-[72px]" : "md:w-64"
        } ${mobileOpen ? "translate-x-0 max-md:visible" : "-translate-x-full max-md:invisible"}`}
      >
        <div
          className={`mb-8 flex items-center justify-between gap-2 px-2 ${
            collapsed ? "md:flex-col md:items-center md:gap-3" : ""
          }`}
        >
          <Link
            href="/admin"
            onClick={onCloseMobile}
            aria-label={collapsed ? "Kytalist Admin dashboard" : undefined}
            className={`group relative flex min-w-0 items-center gap-2.5 font-display text-lg font-bold text-[#0B4650] ${
              collapsed ? "md:justify-center" : ""
            }`}
          >
            {collapsed ? <CollapsedLabel text="Dashboard" /> : null}
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0B4650] text-white">
              <Sparkles className="h-4 w-4" aria-hidden />
            </span>
            <span className={`truncate ${collapsed ? "md:hidden" : ""}`}>
              Kytalist Admin
            </span>
          </Link>

          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-controls="admin-sidebar"
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? undefined : "Collapse sidebar"}
            className="group relative hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#0B4650]/55 transition-colors hover:bg-[#0B4650]/8 hover:text-[#0B4650] focus:outline-none focus:ring-2 focus:ring-[#0B4650]/20 md:flex"
          >
            {collapsed ? <CollapsedLabel text="Expand sidebar" /> : null}
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden />
            )}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#0B4650]/55 transition-colors hover:bg-[#0B4650]/8 hover:text-[#0B4650] focus:outline-none focus:ring-2 focus:ring-[#0B4650]/20 md:hidden"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <nav className="flex flex-col gap-1">
          {visibleLinks.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(href);
            const badge =
              href === REVIEW_HREF && pendingCount && pendingCount > 0
                ? pendingCount > 99
                  ? "99+"
                  : String(pendingCount)
                : null;
            const badgeLabel = badge
              ? `${label} (${pendingCount} in review)`
              : label;
            return (
              <Link
                key={href}
                href={href}
                onClick={onCloseMobile}
                title={collapsed ? undefined : badge ? badgeLabel : undefined}
                aria-label={collapsed || badge ? badgeLabel : undefined}
                className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                  collapsed ? "md:justify-center md:px-0" : ""
                } ${
                  active
                    ? "bg-[#0B4650] text-white shadow-sm"
                    : "text-[#0B4650]/75 hover:bg-white hover:text-[#0B4650]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
                <span className={`truncate ${collapsed ? "md:hidden" : ""}`}>
                  {label}
                </span>
                {collapsed ? (
                  <CollapsedLabel
                    text={label}
                    {...(badge ? { badge: `${pendingCount} in review` } : {})}
                  />
                ) : null}
                {badge ? (
                  <span
                    aria-hidden
                    className={`ml-auto inline-flex min-w-[1.25rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      active
                        ? "bg-white text-[#0B4650]"
                        : "bg-[#F28F6B] text-white"
                    } ${
                      collapsed
                        ? "md:absolute md:right-1.5 md:top-1 md:ml-0 md:min-w-[1rem] md:px-1 md:text-[9px]"
                        : ""
                    }`}
                  >
                    {badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <Link
          href="/"
          onClick={onCloseMobile}
          aria-label={collapsed ? "View public site" : undefined}
          className={`group relative mt-auto flex items-center gap-2 px-3 pt-8 text-xs font-semibold text-[#0B4650]/50 transition-colors hover:text-[#0B4650] ${
            collapsed ? "md:justify-center md:px-0" : ""
          }`}
        >
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className={`truncate ${collapsed ? "md:hidden" : ""}`}>
            View public site
          </span>
          {collapsed ? <CollapsedLabel text="View public site" /> : null}
        </Link>
      </aside>
    </>
  );
}

/**
 * Label shown beside an icon while the sidebar is collapsed (desktop only),
 * on hover and on keyboard focus. Purely visual: the link/button already has
 * an aria-label, so this is hidden from screen readers. The parent needs the
 * `group relative` classes.
 */
function CollapsedLabel({ text, badge }: { text: string; badge?: string }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-x-1 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0B4650] px-2.5 py-1.5 font-sans text-xs font-semibold text-white opacity-0 shadow-lg transition duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 md:flex"
    >
      {/* little arrow pointing at the icon */}
      <span className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-[#0B4650]" />
      <span className="relative">{text}</span>
      {badge ? (
        <span className="relative rounded-full bg-[#F28F6B] px-1.5 py-0.5 text-[10px] font-bold leading-none">
          {badge}
        </span>
      ) : null}
    </span>
  );
}
