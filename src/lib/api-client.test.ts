import { http, HttpResponse } from "msw/http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  identityApi,
  maintenanceApi,
  notificationsApi,
  propertyApi,
  setAccessToken,
} from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

const baseUrl = new URL("/v1", window.location.href).href;
const workOrdersUrl = `${baseUrl}/work-orders`;
const refreshUrl = new URL("/api/v1/auth/refresh", window.location.href).href;
const itemsUrl = new URL("/api/property/items", window.location.href).href;
const notificationsUrl = new URL(
  "/api/notifications/notifications",
  window.location.href,
).href;

beforeEach(() => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_PROPERTY_URL", "");
  vi.stubEnv("VITE_MAINTENANCE_URL", `${baseUrl}/`);
  vi.stubEnv("VITE_NOTIFICATIONS_URL", "");
});

afterEach(async () => {
  setAccessToken(null);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await i18n.changeLanguage("en");
});

describe("apiClient", () => {
  it("includes cookies and reads the current language on each request", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    server.use(
      http.get(workOrdersUrl, ({ request }) =>
        HttpResponse.json({ language: request.headers.get("accept-language") }),
      ),
    );

    await i18n.changeLanguage("en");
    await expect(maintenanceApi("/work-orders")).resolves.toEqual({
      language: "en",
    });

    await i18n.changeLanguage("sq");
    await expect(maintenanceApi("work-orders")).resolves.toEqual({
      language: "sq",
    });
    expect(fetchSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: workOrdersUrl, credentials: "include" }),
    );
  });

  it("maps a backend error to ApiError", async () => {
    const error = {
      code: "VALIDATION_ERROR",
      message: "Title is required",
      details: { title: "required" },
    };
    server.use(
      http.post(workOrdersUrl, () => HttpResponse.json(error, { status: 422 })),
    );

    const request = maintenanceApi("/work-orders", { method: "POST" });

    await expect(request).rejects.toBeInstanceOf(ApiError);
    await expect(request).rejects.toMatchObject({ statusCode: 422, ...error });
  });

  it("preserves the HTTP status for a non-JSON error", async () => {
    server.use(
      http.get(workOrdersUrl, () =>
        HttpResponse.text("Bad gateway", { status: 502 }),
      ),
    );

    await expect(maintenanceApi("/work-orders")).rejects.toMatchObject({
      statusCode: 502,
      code: "HTTP_ERROR",
    });
  });

  it("returns undefined for a response with no body", async () => {
    server.use(
      http.delete(workOrdersUrl, () => new HttpResponse(null, { status: 204 })),
    );

    await expect(
      maintenanceApi<void>("/work-orders", { method: "DELETE" }),
    ).resolves.toBeUndefined();
  });

  it("maps a network failure to ApiError", async () => {
    server.use(http.get(workOrdersUrl, () => HttpResponse.error()));

    await expect(maintenanceApi("/work-orders")).rejects.toMatchObject({
      statusCode: 0,
      code: "NETWORK_ERROR",
    });
  });

  it("reports an invalid success response", async () => {
    server.use(http.get(workOrdersUrl, () => HttpResponse.text("Not JSON")));

    await expect(maintenanceApi("/work-orders")).rejects.toMatchObject({
      statusCode: 200,
      code: "INVALID_RESPONSE",
    });
  });

  it.each([
    ["Identity", "VITE_IDENTITY_URL", "/api/v1", identityApi],
    ["Property", "VITE_PROPERTY_URL", "/api/property", propertyApi],
    ["Maintenance", "VITE_MAINTENANCE_URL", "/api/maintenance", maintenanceApi],
    [
      "Notifications",
      "VITE_NOTIFICATIONS_URL",
      "/api/notifications",
      notificationsApi,
    ],
  ] as const)(
    "routes %s through its configured URL or Vite proxy",
    async (_service, envName, proxyPath, client) => {
      const configured = "https://service.example.test/api/v1";
      const headers = {
        "Access-Control-Allow-Origin": window.location.origin,
        "Access-Control-Allow-Credentials": "true",
      };
      vi.stubEnv(envName, `${configured}/`);
      server.use(
        http.options(
          `${configured}/items`,
          () =>
            new HttpResponse(null, {
              status: 204,
              headers: {
                ...headers,
                "Access-Control-Allow-Headers": "Accept-Language",
              },
            }),
        ),
        http.get(`${configured}/items`, () =>
          HttpResponse.json("configured", { headers }),
        ),
      );
      await expect(client("/items")).resolves.toBe("configured");

      vi.stubEnv(envName, "");
      const proxyUrl = new URL(`${proxyPath}/items`, window.location.href).href;
      server.use(http.get(proxyUrl, () => HttpResponse.json("proxy")));
      await expect(client("/items")).resolves.toBe("proxy");
    },
  );

  it("shares one refresh between services and replays the request body", async () => {
    setAccessToken("expired");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const refresh = vi.fn();
    const unauthorized = vi.fn();
    let releaseRefresh!: () => void;
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });
    const body = JSON.stringify({ title: "Inspect boiler" });
    server.use(
      http.post(refreshUrl, async ({ request }) => {
        refresh(request.headers.get("authorization"));
        await refreshGate;
        return HttpResponse.json({ accessToken: "renewed" });
      }),
      http.post(workOrdersUrl, async ({ request }) => {
        expect(await request.text()).toBe(body);
        if (request.headers.get("authorization") === "Bearer renewed") {
          return HttpResponse.json({ id: 1 });
        }
        unauthorized();
        return new HttpResponse(null, { status: 401 });
      }),
      http.get(itemsUrl, ({ request }) => {
        if (request.headers.get("authorization") === "Bearer renewed") {
          return HttpResponse.json([]);
        }
        unauthorized();
        return new HttpResponse(null, { status: 401 });
      }),
    );

    const requests = Promise.all([
      maintenanceApi("/work-orders", { method: "POST", body }),
      propertyApi("/items"),
    ]);
    try {
      await vi.waitFor(() => expect(unauthorized).toHaveBeenCalledTimes(2));
    } finally {
      releaseRefresh();
    }

    await expect(requests).resolves.toEqual([{ id: 1 }, []]);
    expect(refresh).toHaveBeenCalledExactlyOnceWith(null);
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        url: refreshUrl,
        credentials: "include",
      }),
    );
  });

  it("uses the updated token when a stale 401 arrives after the refresh", async () => {
    setAccessToken("expired");
    const refresh = vi.fn(() => HttpResponse.json({ accessToken: "renewed" }));
    let releaseResponse!: () => void;
    const lateResponse = new Promise<void>((resolve) => {
      releaseResponse = resolve;
    });
    server.use(
      http.post(refreshUrl, refresh),
      http.get(workOrdersUrl, ({ request }) =>
        request.headers.get("authorization") === "Bearer renewed"
          ? HttpResponse.json([])
          : new HttpResponse(null, { status: 401 }),
      ),
      http.get(notificationsUrl, async ({ request }) => {
        if (request.headers.get("authorization") === "Bearer renewed") {
          return HttpResponse.json([]);
        }
        await lateResponse;
        return new HttpResponse(null, { status: 401 });
      }),
    );

    const notifications = notificationsApi("/notifications");
    try {
      await expect(maintenanceApi("/work-orders")).resolves.toEqual([]);
    } finally {
      releaseResponse();
    }
    await expect(notifications).resolves.toEqual([]);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("returns the original error if refresh fails", async () => {
    const refresh = vi.fn(() => new HttpResponse(null, { status: 401 }));
    const original = vi.fn(() =>
      HttpResponse.json({ code: "SESSION_EXPIRED" }, { status: 401 }),
    );
    server.use(http.post(refreshUrl, refresh), http.get(itemsUrl, original));

    await expect(propertyApi("/items")).rejects.toMatchObject({
      statusCode: 401,
      code: "SESSION_EXPIRED",
    });
    expect(original).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("retries a request once and skips refresh for public requests", async () => {
    const refresh = vi.fn(() => HttpResponse.json({ accessToken: "renewed" }));
    const original = vi.fn(() => new HttpResponse(null, { status: 401 }));
    server.use(http.post(refreshUrl, refresh), http.get(itemsUrl, original));

    await expect(propertyApi("/items", { auth: false })).rejects.toMatchObject({
      statusCode: 401,
    });
    expect(refresh).not.toHaveBeenCalled();

    await expect(propertyApi("/items")).rejects.toMatchObject({
      statusCode: 401,
    });
    expect(refresh).toHaveBeenCalledOnce();
    expect(original).toHaveBeenCalledTimes(3);
  });
});
