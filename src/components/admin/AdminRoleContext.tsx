"use client";

import { createContext, useContext } from "react";

export type AdminViewerRole = "admin" | "staff";

const AdminRoleContext = createContext<AdminViewerRole>("admin");

export const AdminRoleProvider = AdminRoleContext.Provider;

export function useAdminRole(): AdminViewerRole {
  return useContext(AdminRoleContext);
}

/** The signed-in admin/staff user, as returned by `/auth/me`. */
export type AdminViewer = {
  id: string;
  email: string;
  name: string | null;
  role: AdminViewerRole;
  /** "Send for review" publishes directly for this user. */
  autoApproveSubmissions: boolean;
};

const AdminViewerContext = createContext<AdminViewer | null>(null);

export const AdminViewerProvider = AdminViewerContext.Provider;

export function useAdminViewer(): AdminViewer | null {
  return useContext(AdminViewerContext);
}
