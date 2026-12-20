export const apiPrefix = "/api/v1";
export const notificationsSocketPath = "/ws";

export const serviceRoutes = {
  identity: { path: apiPrefix, port: 3001 },
  property: { path: "/api/property", port: 3002 },
  maintenance: { path: "/api/maintenance", port: 3000 },
  notifications: { path: "/api/notifications", port: 3003 },
} as const;
