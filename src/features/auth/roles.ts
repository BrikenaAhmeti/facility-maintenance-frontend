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
