import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import App from "@/app/app";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { propertyApi, setAccessToken } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

const endpoint = (path: string) => new URL(path, window.location.origin).href;

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllEnvs();
});

it("restores once, protects role routes, and clears the session on logout or expiry", async () => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_PROPERTY_URL", "");
  await i18n.changeLanguage("en");
  window.history.replaceState(null, "", "/admin/registrations");

  let user: CurrentUser = {
    userId: "client-user",
    orgId: "client-organization",
    fullName: "Client User",
    email: "client@example.test",
    phone: null,
    role: "client_user",
    skills: [],
    unitIds: [],
    language: "en",
    active: true,
  };
  let hasSession = true;
  const refresh = vi.fn(() =>
    hasSession
      ? HttpResponse.json({ accessToken: "restored" })
      : new HttpResponse(null, { status: 401 }),
  );
  const logout = vi.fn(() => {
    hasSession = false;
    return new HttpResponse(null, { status: 204 });
  });
  const login = vi.fn(async ({ request }: { request: Request }) => {
    const credentials = await request.json();
    expect(credentials).toMatchObject({
      email: "dispatch@example.test",
      client: "web",
    });
    const password =
      typeof credentials === "object" &&
      credentials !== null &&
      "password" in credentials
        ? credentials.password
        : undefined;
    if (password === "dispatcher-password") {
      hasSession = true;
      user = {
        ...user,
        userId: "dispatcher",
        email: "dispatch@example.test",
        role: "dispatcher",
        fullName: "Dispatcher",
        orgId: null,
      };
      return HttpResponse.json({ accessToken: "signed-in" });
    }
    if (password === "locked") {
      return HttpResponse.json(
        { code: "AUTH_LOCKED" },
        { status: 429, headers: { "Retry-After": "61" } },
      );
    }
    return HttpResponse.json(
      { code: "AUTH_INVALID_CREDENTIALS" },
      { status: 401 },
    );
  });
  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), refresh),
    http.post(endpoint("/api/v1/auth/login"), login),
    http.post(endpoint("/api/v1/auth/logout"), logout),
    http.get(endpoint("/api/v1/users/me"), ({ request }) => {
      expect(request.headers.get("authorization")).toBe(
        user.role === "dispatcher" ? "Bearer signed-in" : "Bearer restored",
      );
      return HttpResponse.json(user);
    }),
    http.get(endpoint("/api/v1/users"), () =>
      HttpResponse.json({
        data: [],
        meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 },
      }),
    ),
    http.get(
      endpoint("/api/property/items"),
      () => new HttpResponse(null, { status: 401 }),
    ),
  );

  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  await screen.findByRole("heading", { name: "Client workspace" });
  expect(window.location.pathname).toBe("/client");
  expect(refresh).toHaveBeenCalledOnce();
  const sidebar = screen.getByRole("navigation", { name: "Main navigation" });
  expect(
    within(sidebar)
      .getByRole("link", { name: "Client workspace" })
      .getAttribute("href"),
  ).toBe("/client");
  expect(
    within(sidebar).queryByRole("link", { name: "Administration" }),
  ).toBeNull();

  fireEvent.click(screen.getByLabelText("Account menu for Client User"));
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await screen.findByRole("heading", { name: "Sign in" });
  expect(logout).toHaveBeenCalledOnce();
  expect(window.location.pathname).toBe("/login");

  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "dispatch@example.test" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "wrong" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Check your email address and password.",
  );
  expect(refresh).toHaveBeenCalledOnce();

  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "locked" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await screen.findByText(
    "Too many failed sign-in attempts. Try again in 2 minutes.",
  );
  await screen.findByText(
    "Too many failed sign-in attempts. Try again in 1 minute.",
    undefined,
    { timeout: 2_500 },
  );
  expect(refresh).toHaveBeenCalledOnce();

  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "dispatcher-password" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await screen.findByRole("heading", { name: "Dispatch" });
  expect(window.location.pathname).toBe("/dispatch");
  expect(login).toHaveBeenCalledTimes(3);

  hasSession = false;
  await act(async () => {
    await expect(propertyApi("items")).rejects.toMatchObject({
      statusCode: 401,
    });
  });
  await screen.findByRole("heading", { name: "Sign in" });
  expect(refresh).toHaveBeenCalledTimes(2);
  expect(window.location.pathname).toBe("/login");
});
