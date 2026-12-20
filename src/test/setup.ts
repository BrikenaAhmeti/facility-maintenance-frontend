import { cleanup } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll } from "vitest";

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
);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());
