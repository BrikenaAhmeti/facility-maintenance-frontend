import { cleanup } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { ws } from "msw/ws";
import { afterAll, afterEach, beforeAll } from "vitest";

const socketUrl = new URL("/ws", window.location.origin);
socketUrl.protocol = socketUrl.protocol === "https:" ? "wss:" : "ws:";
const notificationSocket = ws.link(socketUrl.href);

export const server = setupServer(
  http.get("*/api/notifications/notifications/unread-count", () =>
    HttpResponse.json({ unreadCount: 0 }),
  ),
  http.get("*/api/maintenance/work-orders/:id/messages", () =>
    HttpResponse.json({
      data: [],
      meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
    }),
  ),
  notificationSocket.addEventListener("connection", ({ client }) => {
    client.send(JSON.stringify({ type: "notifications.updated" }));
  }),
);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());
