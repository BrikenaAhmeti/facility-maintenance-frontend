import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { afterEach, expect, it, vi } from "vitest";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import type { FailedDelivery } from "@/features/notifications/failed-delivery-model";
import { server } from "@/test/setup";

const path = "/admin/failed-deliveries";
const api = "*/api/notifications/notifications/dead-letters";
const refreshApi = "*/api/v1/auth/refresh";
const admin: CurrentUser = {
  userId: crypto.randomUUID(),
  orgId: null,
  fullName: "Platform admin",
  email: "admin@example.test",
  phone: null,
  role: "platform_admin",
  mode: null,
  skills: [],
  unitIds: [],
  language: "en",
  active: true,
};
const delivery: FailedDelivery = {
  id: crypto.randomUUID(),
  eventId: crypto.randomUUID(),
  type: "PasswordResetRequested",
  version: 1,
  producer: "identity",
  reason: "delivery_limit",
  status: "failed",
  retryable: true,
  retryCount: 0,
  failedAt: "2026-01-10T12:00:00.000Z",
};

const page = (data: unknown[], current = 1, total = data.length) =>
  HttpResponse.json({
    data,
    meta: {
      page: current,
      pageSize: 10,
      total,
      totalPages: Math.ceil(total / 10),
    },
  });

const open = async (user = admin) => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_NOTIFICATIONS_URL", "");
  vi.stubEnv("VITE_MAINTENANCE_URL", "");
  vi.stubEnv("VITE_PROPERTY_URL", "");
  vi.resetModules();
  history.replaceState(null, "", path);
  const { default: App } = await import("@/app/app");
  const { i18n } = await import("@/lib/i18n");
  await i18n.changeLanguage("en");
  server.use(
    http.post(refreshApi, () =>
      HttpResponse.json({ accessToken: "test-token" }),
    ),
    http.get("*/api/v1/users/me", () => HttpResponse.json(user)),
    http.get("*/api/v1/registration-requests", () => page([])),
  );
  render(<App />);
};

afterEach(() => vi.unstubAllEnvs());

it("shows loading and then an empty list", async () => {
  let release = () => {};
  const request = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    http.get(api, async () => {
      await request;
      return page([]);
    }),
  );

  await open();
  const table = await screen.findByRole("table", { name: "Failed deliveries" });
  expect(within(table).getByRole("status").textContent).toContain("Loading");
  release();
  expect(await within(table).findByText("No failed deliveries.")).toBeTruthy();
});

it("lists redacted metadata, pages through results and retries the selected delivery", async () => {
  let retried = false;
  server.use(
    http.get(api, ({ request }) => {
      const current = Number(new URL(request.url).searchParams.get("page"));
      return current === 1
        ? page([], 1, 11)
        : page(
            [
              {
                ...delivery,
                ...(retried && {
                  status: "retrying",
                  retryable: false,
                  retryCount: 1,
                }),
                content: "Reset code 456789 for private@example.test",
              },
            ],
            2,
            11,
          );
    }),
    http.post(api + "/" + delivery.id + "/retry", () => {
      retried = true;
      return HttpResponse.json(
        { ...delivery, status: "retrying", retryable: false, retryCount: 1 },
        { status: 202 },
      );
    }),
  );

  await open();
  fireEvent.click(await screen.findByRole("button", { name: "Next" }));
  expect(await screen.findByText("PasswordResetRequested")).toBeTruthy();
  expect(location.search).toBe("?page=2");
  expect(screen.queryByText(/456789|private@example\.test/)).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Retry delivery " + delivery.eventId }),
  );
  expect(await screen.findByText("Delivery retry queued.")).toBeTruthy();
  expect(await screen.findByText("Retrying", { exact: true })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Retry delivery/ })).toBeNull();
});

it.each([
  [403, "You do not have access to failed deliveries."],
  [404, "The failed-delivery list is unavailable."],
] as const)(
  "handles HTTP %i without showing the server's error body",
  async (status, message) => {
    server.use(
      http.get(api, () =>
        HttpResponse.json({ message: "private server context" }, { status }),
      ),
    );
    await open();
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByText("private server context")).toBeNull();
    expect(
      screen.queryByRole("table", { name: "Failed deliveries" }),
    ).toBeNull();
  },
);

it("refreshes the list when a retry target has expired", async () => {
  let removed = false;
  server.use(
    http.get(api, () => page(removed ? [] : [delivery])),
    http.post(api + "/" + delivery.id + "/retry", () => {
      removed = true;
      return HttpResponse.json({}, { status: 404 });
    }),
  );

  await open();
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Retry delivery " + delivery.eventId,
    }),
  );
  expect(
    await screen.findByText("This failed delivery is no longer available."),
  ).toBeTruthy();
  expect(await screen.findByText("No failed deliveries.")).toBeTruthy();
});

it("returns an expired session to sign-in and clears the failed-delivery view", async () => {
  let expired = false;
  server.use(
    http.get(api, () => {
      expired = true;
      return HttpResponse.json({}, { status: 401 });
    }),
  );

  await open();
  server.use(
    http.post(refreshApi, () =>
      expired
        ? HttpResponse.json({}, { status: 401 })
        : HttpResponse.json({ accessToken: "test-token" }),
    ),
  );
  expect(
    await screen.findByText("Your session expired. Sign in again."),
  ).toBeTruthy();
  expect(location.pathname).toBe("/login");
  expect(screen.queryByRole("table", { name: "Failed deliveries" })).toBeNull();
});

it("keeps non-platform users out of the route and navigation", async () => {
  const list = vi.fn(() => page([]));
  server.use(http.get(api, list));
  await open({
    ...admin,
    role: "client_admin",
    mode: "self",
    orgId: crypto.randomUUID(),
  });
  await waitFor(() => expect(location.pathname).toBe("/client"));
  expect(screen.queryByRole("link", { name: "Failed deliveries" })).toBeNull();
  expect(list).not.toHaveBeenCalled();
});
