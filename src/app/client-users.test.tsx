import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import App from "@/app/app";
import { setAccessToken } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

const endpoint = (path: string) =>
  new URL("/api/v1/" + path, location.origin).href;

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllEnvs();
});

it("checks the current maintenance mode before offering invitation roles", async () => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_PROPERTY_URL", "");
  await i18n.changeLanguage("en");
  window.history.replaceState(null, "", "/client/users");
  const userId = crypto.randomUUID();
  const orgId = crypto.randomUUID();
  const account = {
    userId,
    orgId,
    fullName: "Client Admin",
    email: "admin@example.test",
    phone: null,
    language: "en",
    role: "client_admin",
    active: true,
    skills: [],
    unitIds: [],
  };
  let currentMode: "managed" | "self" = "self";
  const refresh = vi.fn(() =>
    HttpResponse.json({
      accessToken:
        "header." +
        btoa(JSON.stringify({ sub: userId, mode: currentMode })) +
        ".signature",
    }),
  );
  const invite = vi.fn(async ({ request }: { request: Request }) => {
    const body: unknown = await request.json();
    expect(body).toEqual({
      email: "technician@example.test",
      fullName: "New Technician",
      phone: null,
      language: "en",
      role: "client_technician",
      cityCodes: ["tirana", "durres"],
      skills: ["electrical"],
      allSkills: true,
    });
    return HttpResponse.json({}, { status: 201 });
  });
  server.use(
    http.post(endpoint("auth/refresh"), refresh),
    http.get(endpoint("users/me"), () => HttpResponse.json(account)),
    http.get(endpoint("cities"), () =>
      HttpResponse.json([
        { code: "tirana", nameEn: "Tirana", nameSq: "Tiranë" },
        { code: "durres", nameEn: "Durrës", nameSq: "Durrës" },
      ]),
    ),
    http.get(
      new URL("/api/property/catalog/categories", location.origin).href,
      () =>
        HttpResponse.json([
          { code: "electrical", name: { en: "Electrical", sq: "Elektrike" } },
        ]),
    ),
    http.get(endpoint("users"), ({ request }) => {
      expect(new URL(request.url).searchParams.has("orgId")).toBe(false);
      return HttpResponse.json({
        data: [
          { ...account, status: "active", createdAt: "2026-01-01T00:00:00Z" },
        ],
        meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
      });
    }),
    http.post(endpoint("users/invitations"), invite),
  );
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  await screen.findByRole("heading", { name: "Users" });

  currentMode = "managed";
  fireEvent.click(screen.getByRole("button", { name: "Invite user" }));
  const managed = within(
    await screen.findByRole("dialog", { name: "Invite user" }),
  );
  await waitFor(() =>
    expect(
      managed.getByRole<HTMLButtonElement>("button", {
        name: "Send invitation",
      }).disabled,
    ).toBe(false),
  );
  expect(
    managed.queryByRole("option", { name: "Client technician" }),
  ).toBeNull();
  expect(managed.getByRole("option", { name: "Client user" })).toBeTruthy();
  fireEvent.click(managed.getByRole("button", { name: "Cancel" }));

  currentMode = "self";
  fireEvent.click(screen.getByRole("button", { name: "Invite user" }));
  const selfManaged = within(
    await screen.findByRole("dialog", { name: "Invite user" }),
  );
  await selfManaged.findByRole("option", { name: "Client technician" });
  fireEvent.change(selfManaged.getByRole("combobox", { name: "Role" }), {
    target: { value: "client_technician" },
  });
  fireEvent.change(selfManaged.getByLabelText("Full name"), {
    target: { value: "New Technician" },
  });
  fireEvent.change(selfManaged.getByLabelText("Email"), {
    target: { value: "Technician@Example.Test" },
  });
  fireEvent.click(await selfManaged.findByRole("checkbox", { name: "Tirana" }));
  fireEvent.click(selfManaged.getByRole("checkbox", { name: "Durrës" }));
  fireEvent.click(
    await selfManaged.findByRole("checkbox", { name: "Electrical" }),
  );
  fireEvent.click(selfManaged.getByRole("checkbox", { name: "All skills" }));
  fireEvent.click(selfManaged.getByRole("button", { name: "Send invitation" }));
  await screen.findByText("Invitation sent.");
  expect(refresh).toHaveBeenCalledTimes(3);
  expect(invite).toHaveBeenCalledOnce();
});
