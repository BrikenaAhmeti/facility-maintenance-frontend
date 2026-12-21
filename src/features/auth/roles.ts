import type { CurrentUser } from "./api/auth-api";

export const roles = [
  "platform_admin",
  "dispatcher",
  "our_technician",
  "client_admin",
  "client_user",
  "client_technician",
] as const;

type Role = (typeof roles)[number];

export const clientRoles = [
  "client_admin",
  "client_user",
  "client_technician",
] as const;

export const roleHomes = {
  platform_admin: "/admin",
  dispatcher: "/dispatch",
  our_technician: "/tech",
  client_admin: "/client",
  client_user: "/client",
  client_technician: "/tech",
} as const satisfies Record<Role, string>;

export type RoleHome = (typeof roleHomes)[Role];

export const roleLabels = {
  "/admin": "navigation.admin",
  "/dispatch": "navigation.dispatch",
  "/client": "navigation.client",
  "/tech": "navigation.tech",
} as const satisfies Record<RoleHome, string>;

export const isMaintenanceSupervisor = (user: CurrentUser | null) =>
  user?.role === "client_technician" &&
  Boolean(user.orgId) &&
  user.mode === "self" &&
  user.permissions?.includes("manage_maintenance") === true;

export const canManageClientTeam = (user: CurrentUser | null) =>
  user?.role === "client_admin" || isMaintenanceSupervisor(user);

export const canSchedule = (user: CurrentUser | null) =>
  user?.role === "dispatcher" ||
  (user?.role === "client_admin" && user.mode === "self") ||
  isMaintenanceSupervisor(user);

export const canViewReports = (user: CurrentUser | null) =>
  user?.role === "platform_admin" || user?.role === "client_admin";

export const canSchedulePreventive = (user: CurrentUser | null) =>
  user?.role === "platform_admin" ||
  user?.role === "dispatcher" ||
  (user?.role === "client_admin" && Boolean(user.orgId)) ||
  isMaintenanceSupervisor(user);
