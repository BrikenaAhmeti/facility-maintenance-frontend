import { fireEvent, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import App from "@/app/app";
import type { Registration } from "@/features/registration/registration-model";
import { setAccessToken } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

const endpoint = (path: string) =>
  new URL("/api/v1/" + path, window.location.origin).href;

afterEach(() => {
  vi.unstubAllEnvs();
  setAccessToken(null);
});

it("loads filtered pages, reviews requests, and refreshes the pending badge", async () => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  await i18n.changeLanguage("en");
  window.history.replaceState(null, "", "/admin/registrations");

  const registrations: Registration[] = Array.from(
    { length: 11 },
    (_, index) => ({
      id: crypto.randomUUID(),
      email: "applicant-" + (index + 1) + "@example.test",
      fullName: "Applicant " + (index + 1),
      organizationName: "Test Company",
      organizationType: "business",
      maintenanceMode: "managed",
      businessNumber: "12345",
      buildingName: null,
      unitCount: null,
      phone: null,
      status: "pending",
      reason: null,
      reviewedAt: null,
      createdAt: "2026-01-01T12:00:00.000Z",
    }),
  );
  const quoteId = crypto.randomUUID();
  registrations.push({
    ...registrations[0],
    id: crypto.randomUUID(),
    fullName: "Awaiting Buyer",
    status: "awaiting_payment",
  });
  const review = vi.fn(
    async ({
      params,
      request,
    }: {
      params: { id: string };
      request: Request;
    }) => {
      expect(request.headers.get("authorization")).toBe("Bearer admin-token");
      const input = (await request.json()) as {
        decision: string;
        reason?: string;
      };
      const registration = registrations.find(({ id }) => id === params.id);
      expect(registration).toBeDefined();
      if (!registration) return new HttpResponse(null, { status: 404 });
      if (input.decision === "approve") {
        expect(input).toEqual({
          decision: "approve",
          quoteId,
          billingPeriod: "annual",
        });
      }
      registration.status =
        input.decision === "approve" ? "awaiting_payment" : "rejected";
      registration.reason = input.reason ?? null;
      return HttpResponse.json(registration);
    },
  );
  server.use(
    http.post(endpoint("auth/refresh"), () =>
      HttpResponse.json({ accessToken: "admin-token" }),
    ),
    http.get(endpoint("users/me"), () =>
      HttpResponse.json({
        userId: "admin-user",
        orgId: null,
        fullName: "Platform Administrator",
        email: "admin@example.test",
        phone: null,
        role: "platform_admin",
        skills: [],
        unitIds: [],
        language: "en",
        active: true,
      }),
    ),
    http.get(endpoint("registration-requests"), ({ request }) => {
      expect(request.headers.get("authorization")).toBe("Bearer admin-token");
      const query = new URL(request.url).searchParams;
      const status = query.get("status");
      const page = Number(query.get("page"));
      const pageSize = Number(query.get("pageSize"));
      const rows = registrations.filter(
        (registration) => registration.status === status,
      );
      return HttpResponse.json({
        data: rows.slice((page - 1) * pageSize, page * pageSize),
        meta: {
          page,
          pageSize,
          total: rows.length,
          totalPages: Math.ceil(rows.length / pageSize),
        },
      });
    }),
    http.get(endpoint("registration-requests/:id"), ({ params }) => {
      const registration = registrations.find(({ id }) => id === params.id);
      return HttpResponse.json(registration);
    }),
    http.patch<{ id: string }>(endpoint("registration-requests/:id"), review),
  );

  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  await screen.findByRole("heading", { name: "Registrations" });
  await screen.findByRole("link", { name: "Registrations, 11 pending" });
  expect(
    screen.getByRole<HTMLSelectElement>("combobox", { name: "Status" }).value,
  ).toBe("pending");
  fireEvent.click(await screen.findByRole("button", { name: "Next" }));
  await screen.findByText("Applicant 11");
  expect(screen.queryByText("Awaiting Buyer")).toBeNull();
  expect(new URLSearchParams(window.location.search).get("page")).toBe("2");

  fireEvent.click(screen.getByRole("button", { name: "View details" }));
  const approveDrawer = await screen.findByRole("dialog", {
    name: "Registration details",
  });
  fireEvent.change(
    await within(approveDrawer).findByLabelText("Buyer quote ID"),
    {
      target: { value: quoteId },
    },
  );
  fireEvent.change(within(approveDrawer).getByLabelText("Billing period"), {
    target: { value: "annual" },
  });
  fireEvent.click(
    await within(approveDrawer).findByRole("button", {
      name: "Approve for payment",
    }),
  );
  await screen.findByText(
    "Approved for payment. The applicant will receive a new verification code.",
  );
  await screen.findByRole("link", { name: "Registrations, 10 pending" });
  await screen.findByText("Applicant 1");
  expect(registrations[10].status).toBe("awaiting_payment");
  expect(screen.queryByRole("dialog")).toBeNull();

  const firstRow = screen.getByText("Applicant 1").closest("tr");
  expect(firstRow).toBeTruthy();
  if (!firstRow) throw new Error("Registration row missing");
  fireEvent.click(
    within(firstRow).getByRole("button", { name: "View details" }),
  );
  const rejectDrawer = await screen.findByRole("dialog", {
    name: "Registration details",
  });
  fireEvent.click(
    await within(rejectDrawer).findByRole("button", { name: "Reject request" }),
  );
  fireEvent.click(
    within(rejectDrawer).getByRole("button", { name: "Reject request" }),
  );
  await within(rejectDrawer).findByText(
    "Enter a rejection reason up to 1,000 characters.",
  );
  expect(review).toHaveBeenCalledOnce();
  fireEvent.change(within(rejectDrawer).getByLabelText("Rejection reason"), {
    target: { value: "  Company number could not be verified.  " },
  });
  fireEvent.click(
    within(rejectDrawer).getByRole("button", { name: "Reject request" }),
  );
  await screen.findByText("Registration rejected.");
  await screen.findByRole("link", { name: "Registrations, 9 pending" });
  expect(registrations[0].reason).toBe("Company number could not be verified.");

  fireEvent.change(screen.getByRole("combobox", { name: "Status" }), {
    target: { value: "rejected" },
  });
  await within(screen.getByRole("table", { name: "Registrations" })).findByText(
    "Rejected",
  );
  expect(new URLSearchParams(window.location.search).get("status")).toBe(
    "rejected",
  );

  fireEvent.change(screen.getByRole("combobox", { name: "Status" }), {
    target: { value: "awaiting_payment" },
  });
  const awaitingRow = await screen.findByRole("row", {
    name: /Awaiting Buyer/,
  });
  fireEvent.click(
    within(awaitingRow).getByRole("button", { name: "View details" }),
  );
  const awaitingDrawer = within(
    await screen.findByRole("dialog", { name: "Registration details" }),
  );
  await awaitingDrawer.findByText("Awaiting payment");
  expect(
    awaitingDrawer.queryByRole("button", { name: "Approve for payment" }),
  ).toBeNull();
  expect(
    awaitingDrawer.queryByRole("button", { name: "Reject request" }),
  ).toBeNull();
});
