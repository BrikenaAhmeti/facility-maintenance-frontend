import { http, HttpResponse } from "msw/http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient, ApiError } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

const baseUrl = new URL("/v1", window.location.href).href;
const workOrdersUrl = `${baseUrl}/work-orders`;

beforeEach(() => {
  vi.stubEnv("VITE_API_URL", `${baseUrl}/`);
});

afterEach(async () => {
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
    await expect(apiClient("/work-orders")).resolves.toEqual({
      language: "en",
    });

    await i18n.changeLanguage("sq");
    await expect(apiClient("work-orders")).resolves.toEqual({
      language: "sq",
    });
    expect(fetchSpy).toHaveBeenLastCalledWith(
      workOrdersUrl,
      expect.objectContaining({ credentials: "include" }),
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

    const request = apiClient("/work-orders", { method: "POST" });

    await expect(request).rejects.toBeInstanceOf(ApiError);
    await expect(request).rejects.toMatchObject({ statusCode: 422, ...error });
  });

  it("preserves the HTTP status for a non-JSON error", async () => {
    server.use(
      http.get(workOrdersUrl, () =>
        HttpResponse.text("Bad gateway", { status: 502 }),
      ),
    );

    await expect(apiClient("/work-orders")).rejects.toMatchObject({
      statusCode: 502,
      code: "HTTP_ERROR",
    });
  });

  it("returns undefined for a response with no body", async () => {
    server.use(
      http.delete(workOrdersUrl, () => new HttpResponse(null, { status: 204 })),
    );

    await expect(
      apiClient<void>("/work-orders", { method: "DELETE" }),
    ).resolves.toBeUndefined();
  });

  it("maps a network failure to ApiError", async () => {
    server.use(http.get(workOrdersUrl, () => HttpResponse.error()));

    await expect(apiClient("/work-orders")).rejects.toMatchObject({
      statusCode: 0,
      code: "NETWORK_ERROR",
    });
  });

  it("reports an invalid success response", async () => {
    server.use(http.get(workOrdersUrl, () => HttpResponse.text("Not JSON")));

    await expect(apiClient("/work-orders")).rejects.toMatchObject({
      statusCode: 200,
      code: "INVALID_RESPONSE",
    });
  });
});
