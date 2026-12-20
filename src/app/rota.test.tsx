import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { afterEach, expect, it, vi } from "vitest";
import { setAccessToken } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

const url = (path: string) => new URL(path, location.origin).href;
const identity = (path: string) => url("/api/v1/" + path);
const maintenance = (path: string) => url("/api/maintenance/" + path);
const emptyPage = { page: 1, pageSize: 100, total: 0, totalPages: 0 };

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllEnvs();
});

it("shows a scoped rota, preserves the existing shift when a substitute is unavailable, and denies billing to a supervisor", async () => {
  for (const service of ["IDENTITY", "PROPERTY", "MAINTENANCE"])
    vi.stubEnv(`VITE_${service}_URL`, "");
  await i18n.changeLanguage("en");
  window.history.replaceState(null, "", "/rota?week=2030-01-07");
  const orgId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const replacementId = crypto.randomUUID();
  const shiftId = crypto.randomUUID();
  const staff = {
    userId,
    orgId,
    fullName: "Nora Hoxha",
    email: "nora@example.test",
    phone: null,
    language: "en",
    role: "client_technician",
    mode: "self",
    active: true,
    skills: ["electrical"],
    cityCodes: ["tirana"],
    unitIds: [],
    allSkills: false,
    permissions: ["manage_maintenance"],
    manageMaintenance: true,
    status: "active",
    createdAt: "2026-01-01T00:00:00Z",
  };
  const replacement = {
    ...staff,
    userId: replacementId,
    fullName: "Arben Basha",
    permissions: [],
    manageMaintenance: false,
  };
  const monday = "2030-01-07";
  const setSubstitute = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({ technicianId: replacementId });
    return HttpResponse.json(
      { code: "SHIFT_SUBSTITUTE_UNAVAILABLE" },
      { status: 409 },
    );
  });
  const grantCash = vi.fn(() => new HttpResponse(null, { status: 403 }));
  const billing = vi.fn(() => new HttpResponse(null, { status: 403 }));
  const notify = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({ notifyAllQualified: true });
    return new HttpResponse(null, { status: 204 });
  });
  server.use(
    http.post(identity("auth/refresh"), () =>
      HttpResponse.json({
        accessToken:
          "header." +
          btoa(JSON.stringify({ sub: userId, mode: "self" })) +
          ".signature",
      }),
    ),
    http.get(identity("users/me"), () => HttpResponse.json(staff)),
    http.get(identity("users"), () =>
      HttpResponse.json({
        data: [staff, replacement],
        meta: { ...emptyPage, total: 2, totalPages: 1 },
      }),
    ),
    http.get(identity("cities"), () =>
      HttpResponse.json([
        { code: "tirana", nameEn: "Tirana", nameSq: "Tiranë" },
      ]),
    ),
    http.get(url("/api/property/catalog/categories"), () =>
      HttpResponse.json([
        { code: "electrical", name: { en: "Electrical", sq: "Elektrike" } },
      ]),
    ),
    http.get(identity("subscriptions"), billing),
    http.patch(identity(`users/${userId}/permissions/record-cash`), grantCash),
    http.get(maintenance("schedules"), ({ request }) => {
      expect(new URL(request.url).searchParams.get("weekStart")).toBe(monday);
      return HttpResponse.json({
        orgId,
        weekStart: monday,
        timeZone: "Europe/Tirane",
        templates: [0, 360, 720, 1080].map((startMinute) => ({
          startMinute,
          endMinute: startMinute + 360,
        })),
        occurrences: [
          {
            id: shiftId,
            orgId,
            cityCode: "tirana",
            weekday: 1,
            startMinute: 0,
            endMinute: 360,
            date: monday,
            technicianId: userId,
            replacementId: null,
            effectiveId: userId,
            available: true,
          },
        ],
        absences: [],
        technicians: [staff, replacement],
        notifyAllQualified: notify.mock.calls.length > 0,
      });
    }),
    http.patch(maintenance("schedules/settings"), notify),
    http.get(maintenance("work-orders"), () =>
      HttpResponse.json({ data: [], meta: emptyPage }),
    ),
    http.get(maintenance("work-orders/offers"), () => HttpResponse.json([])),
    http.get(maintenance("work-orders/dispatch-notices"), () =>
      HttpResponse.json([
        {
          id: shiftId,
          number: "WO-2030-00001",
          title: "Stairwell lighting",
          outcome: "offered",
        },
      ]),
    ),
    http.put(
      maintenance(`schedules/shifts/${shiftId}/substitutions/${monday}`),
      setSubstitute,
    ),
  );
  const { default: App } = await import("@/app/app");
  render(<App />);
  await screen.findByRole("heading", { name: "Weekly rota" });
  expect(screen.getAllByText("Coverage gap").length).toBe(7);
  const checkbox = screen.getByRole<HTMLInputElement>("checkbox", {
    name: /Notify all qualified technicians/,
  });
  fireEvent.click(checkbox);
  await waitFor(() => expect(checkbox.checked).toBe(true));
  expect(notify).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Substitute" }));
  const dialog = within(
    await screen.findByRole("dialog", { name: "Substitute" }),
  );
  await dialog.findByRole("option", { name: "Arben Basha" });
  fireEvent.change(dialog.getByRole("combobox", { name: "Replacement" }), {
    target: { value: replacementId },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Save changes" }));
  expect((await dialog.findByRole("alert")).textContent).toMatch(/unavailable/);
  expect(setSubstitute).toHaveBeenCalledOnce();
  expect(screen.getByRole("article").textContent).toMatch(/Nora Hoxha/);
  fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));

  expect(screen.queryByRole("link", { name: "Billing" })).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: "Work orders" }));
  await screen.findByText("Work offered");
  expect(screen.getByText("WO-2030-00001 · Stairwell lighting")).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: "Users" }));
  await screen.findByRole("heading", { name: "Users" });
  expect(screen.getByRole("button", { name: "Invite user" })).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: /grant|revoke|cash/i }),
  ).toBeNull();

  window.history.pushState(null, "", "/client/billing");
  window.dispatchEvent(new PopStateEvent("popstate"));
  await waitFor(() => expect(window.location.pathname).toBe("/tech"));
  await screen.findByText("No offers are available right now.");
  expect(billing).not.toHaveBeenCalled();
  expect(grantCash).not.toHaveBeenCalled();
});
