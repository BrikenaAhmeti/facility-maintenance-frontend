import type { QueryClient } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import type {
  SubscriptionChange,
  SubscriptionSelection,
} from "@/features/billing/subscription-change-model";
import { server } from "@/test/setup";

const orgId = "07739628-4410-445f-b257-e5c354688e07";
const subscriptionId = "cd044c2b-754e-4654-b9d4-b3ed63064303";
const invoiceId = "32a51c67-8653-4b82-8f76-01a2e6d733c3";
const receiptId = "a45abb19-2e9b-45e9-91bf-8f6f3e724ef1";
const staffId = "980021e0-0a27-44d8-9adf-ff53f7165be6";
const date = "2025-03-01T00:00:00.000Z";
const endpoint = (path: string) =>
  new URL("/api/v1/" + path, window.location.origin).href;
const admin: CurrentUser = {
  userId: "fd3eb85c-407f-43bd-98df-f93e9a55175a",
  orgId: null,
  fullName: "Platform Administrator",
  email: "admin@example.test",
  phone: null,
  role: "platform_admin",
  skills: [],
  unitIds: [],
  language: "en",
  active: true,
};
const owner: CurrentUser = {
  ...admin,
  userId: "ffeb6065-c4a8-4174-a167-310ccc87d5e1",
  orgId,
  role: "client_admin",
  fullName: "Client Administrator",
  email: "owner@example.test",
};
const receipt = { id: receiptId, issuedAt: date };
const paidInvoice = {
  id: invoiceId,
  subscriptionId,
  organizationId: orgId,
  sequence: 2,
  status: "paid",
  periods: 3,
  billingPeriod: "monthly",
  currency: "EUR",
  totalCents: 22_200,
  createdAt: date,
  renewalOn: "2025-03-01",
  paidThrough: "2025-05-31",
  receipt,
};
const subscription = {
  id: subscriptionId,
  organizationId: orgId,
  status: "active",
  billingPeriod: "monthly",
  billingSuspendedAt: null,
  graceEndsAt: null,
  cancelAt: null,
  paidThrough: "2025-05-31",
  renewalOn: "2025-06-01",
};
const client = {
  id: orgId,
  name: "Example Offices",
  type: "business",
  maintenanceMode: "managed",
  status: "active",
  manualHold: false,
  billingSuspendedAt: null,
  businessNumber: "124",
  buildingName: null,
  unitCount: null,
  createdAt: date,
};

const page = (data: object[]) =>
  HttpResponse.json({
    data,
    meta: {
      page: 1,
      pageSize: 10,
      total: data.length,
      totalPages: data.length ? 1 : 0,
    },
  });

const session = (user: CurrentUser) => {
  server.use(
    http.post(endpoint("auth/refresh"), () =>
      HttpResponse.json({ accessToken: "billing-session" }),
    ),
    http.get(endpoint("users/me"), () => HttpResponse.json(user)),
    http.get(endpoint("registration-requests"), () => page([])),
  );
};

const open = async (path: string) => {
  vi.resetModules();
  vi.stubEnv("VITE_IDENTITY_URL", "");
  window.history.replaceState(null, "", path);
  const { QueryClient } = await import("@tanstack/react-query");
  const removeQueries = vi.spyOn(QueryClient.prototype, "removeQueries");
  const { default: App } = await import("@/app/app");
  const { i18n } = await import("@/lib/i18n");
  await i18n.changeLanguage("en");
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  return removeQueries;
};

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  sessionStorage.clear();
});

it("records three cash periods and preserves a separate manual hold after payment", async () => {
  session(admin);
  let paid = false;
  const preview = {
    subscriptionId,
    billingPeriod: "monthly",
    periods: 3,
    collectedOn: "2025-03-01",
    startsOn: "2025-03-01",
    endsAt: "2025-06-01T00:00:00.000Z",
    paidThrough: "2025-05-31",
    currency: "EUR",
    amountCents: 22_200,
  };
  const staff = {
    ...admin,
    userId: staffId,
    role: "dispatcher",
    fullName: "Cash Collector",
    email: "staff@example.test",
    status: "active",
    createdAt: date,
  };
  const record = vi.fn(async ({ request }: { request: Request }) => {
    const payment = (await request.json()) as { reference: string };
    expect(payment).toEqual({
      periods: 3,
      collectedOn: preview.collectedOn,
      startsOn: preview.startsOn,
      amountCents: 22_200,
      reference: payment.reference,
    });
    if (payment.reference === "DUPLICATE") {
      return HttpResponse.json(
        { code: "CASH_REFERENCE_IN_USE" },
        { status: 409 },
      );
    }
    expect(payment.reference).toBe("CASH-222");
    paid = true;
    return HttpResponse.json(
      { ...preview, invoiceId, receiptId, reference: payment.reference },
      { status: 201 },
    );
  });
  const permission = vi.fn(async ({ request }: { request: Request }) => {
    const input = await request.json();
    expect(input).toEqual({ granted: true });
    return HttpResponse.json({ userId: staffId, granted: true });
  });
  const correction = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({
      deltaCents: -200,
      reason: "Corrected the cash count",
    });
    return HttpResponse.json(
      {
        id: crypto.randomUUID(),
        invoiceId,
        deltaCents: -200,
        reason: "Corrected the cash count",
        recordedAt: date,
      },
      { status: 201 },
    );
  });
  const download = vi.fn(({ request }: { request: Request }) => {
    expect(request.headers.get("authorization")).toBe("Bearer billing-session");
    return new HttpResponse("%PDF-1.7\n", {
      headers: { "Content-Type": "application/pdf" },
    });
  });
  server.use(
    http.get(endpoint("clients/" + orgId), () =>
      HttpResponse.json({
        ...client,
        status: "suspended",
        manualHold: true,
        billingSuspendedAt: paid ? null : date,
      }),
    ),
    http.get(endpoint("subscriptions/" + subscriptionId), () =>
      HttpResponse.json({
        ...subscription,
        billingSuspendedAt: paid ? null : date,
      }),
    ),
    http.get(endpoint("invoices"), () =>
      page([
        paid
          ? paidInvoice
          : { ...paidInvoice, receipt: null, totalCents: 7400 },
      ]),
    ),
    http.get(endpoint("users"), ({ request }) =>
      page(
        new URL(request.url).searchParams.get("role") === "dispatcher"
          ? [staff]
          : [],
      ),
    ),
    http.patch(
      endpoint("users/" + staffId + "/permissions/record-cash"),
      permission,
    ),
    http.post(
      endpoint("subscriptions/" + subscriptionId + "/cash/preview"),
      async ({ request }) => {
        expect(await request.json()).toEqual({
          periods: 3,
          collectedOn: preview.collectedOn,
        });
        return HttpResponse.json(preview);
      },
    ),
    http.post(endpoint("subscriptions/" + subscriptionId + "/cash"), record),
    http.get(endpoint("invoices/" + invoiceId), () =>
      HttpResponse.json({
        ...paidInvoice,
        clientName: client.name,
        lines: [
          { position: 1, code: "plan_base", quantity: 3, unitPriceCents: 7400 },
        ],
        paymentAttempt: { method: "cash", status: "succeeded" },
        cash: {
          amountCents: 22_200,
          reference: "CASH-222",
          collectedOn: preview.collectedOn,
          paidThrough: preview.paidThrough,
        },
        corrections: correction.mock.calls.length
          ? [
              {
                id: receiptId,
                invoiceId,
                deltaCents: -200,
                reason: "Corrected the cash count",
                recordedAt: date,
              },
            ]
          : [],
      }),
    ),
    http.post(
      endpoint("invoices/" + invoiceId + "/cash-corrections"),
      correction,
    ),
    http.get(endpoint("invoices/" + invoiceId + "/receipt.pdf"), download),
  );

  await open("/admin/clients/" + orgId);
  await screen.findByText("Billing suspension");
  expect(screen.getByText("Manual suspension")).toBeTruthy();
  await screen.findByRole("option", { name: /Cash Collector/ });
  fill("Choose a staff member", staffId);
  fireEvent.click(screen.getByRole("button", { name: "Grant cash recording" }));
  await screen.findByText("Cash recording access granted.");
  expect(permission).toHaveBeenCalledOnce();
  await screen.findByLabelText("Billing periods");
  fill("Billing periods", "3");
  fill("Collection date", preview.collectedOn);
  fireEvent.click(screen.getByRole("button", { name: "Preview cash payment" }));
  await screen.findByText("€222.00");

  const submitCash = async (reference: string) => {
    fill("Cash reference", reference);
    fireEvent.click(
      screen.getByRole("button", { name: "Record cash payment" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Record cash payment",
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Record cash payment" }),
    );
  };
  await submitCash("DUPLICATE");
  const duplicate = await screen.findByText(
    "This cash reference has already been recorded.",
  );
  expect(
    screen.getByLabelText("Cash reference").getAttribute("aria-describedby"),
  ).toContain(duplicate.id);

  await submitCash("CASH-222");
  await waitFor(() =>
    expect(screen.queryByText("Billing suspension")).toBeNull(),
  );
  expect(record).toHaveBeenCalledTimes(2);
  expect(screen.getByText("Manual suspension")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Lift manual suspension" }),
  ).toBeTruthy();
  expect(
    within(screen.getByRole("table", { name: "Invoices" })).getByText(
      "€222.00",
    ),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "View invoice 2" }));
  const details = within(await screen.findByRole("dialog"));
  await details.findByText("CASH-222");
  const linkClick = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  fireEvent.click(details.getByRole("button", { name: "Download receipt" }));
  await waitFor(() => expect(linkClick).toHaveBeenCalledOnce());
  expect(download).toHaveBeenCalledOnce();
  fireEvent.change(details.getByLabelText("Adjustment in EUR"), {
    target: { value: "-2,00" },
  });
  fireEvent.change(details.getByLabelText("Reason"), {
    target: { value: "Corrected the cash count" },
  });
  fireEvent.click(details.getByRole("button", { name: "Add correction" }));
  await details.findByText("Corrected the cash count");
});

it("creates a pending client from a buyer quote and opens its billing record", async () => {
  session(admin);
  const quoteId = crypto.randomUUID();
  const create = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toMatchObject({
      quoteId,
      billingPeriod: "annual",
      name: "New Client",
      type: "private",
      admin: { email: "new@example.test", fullName: "New Administrator" },
    });
    return HttpResponse.json(
      {
        status: "awaiting_payment",
        id: crypto.randomUUID(),
        subscriptionId,
        invoiceId,
        expiresAt: date,
      },
      { status: 201 },
    );
  });
  server.use(
    http.get(endpoint("clients"), () => page([])),
    http.post(endpoint("clients"), create),
    http.get(endpoint("subscriptions/" + subscriptionId), () =>
      HttpResponse.json({
        ...subscription,
        status: "pending",
        organizationId: null,
        billingPeriod: "annual",
        renewalOn: null,
      }),
    ),
    http.get(endpoint("invoices"), () =>
      page([
        {
          ...paidInvoice,
          status: "pending",
          organizationId: null,
          receipt: null,
        },
      ]),
    ),
  );
  await open("/admin/clients");
  fireEvent.click(await screen.findByRole("button", { name: "Create client" }));
  const dialog = within(
    await screen.findByRole("dialog", { name: "Create client" }),
  );
  fireEvent.change(dialog.getByLabelText("Client name"), {
    target: { value: "New Client" },
  });
  fireEvent.change(dialog.getByLabelText("Client type"), {
    target: { value: "private" },
  });
  fireEvent.change(dialog.getByLabelText("Full name"), {
    target: { value: "New Administrator" },
  });
  fireEvent.change(dialog.getByLabelText("Email"), {
    target: { value: "new@example.test" },
  });
  fireEvent.change(dialog.getByLabelText("Buyer quote ID"), {
    target: { value: quoteId },
  });
  fireEvent.change(dialog.getByLabelText("Billing period"), {
    target: { value: "annual" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Create client" }));
  await screen.findByRole("heading", { name: "Client awaiting payment" });
  expect(window.location.pathname).toBe("/admin/clients/" + subscriptionId);
  await screen.findByRole("heading", { name: "Cash payment" });
  expect(create).toHaveBeenCalledOnce();
});

it("lets the owner retry and schedule cancellation, then clears billing on suspension", async () => {
  session(owner);
  let suspended = false;
  let paid = false;
  let cancelled = false;
  const graceEndsAt = new Date(Date.now() + 12 * 3_600_000).toISOString();
  const retry = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({ testOutcome: "success" });
    paid = true;
    return HttpResponse.json(paidInvoice);
  });
  const cancel = vi.fn(() => {
    cancelled = true;
    return HttpResponse.json({
      ...subscription,
      cancelAt: "2027-02-01T00:00:00.000Z",
      renewalOn: null,
    });
  });
  const invoice = () =>
    paid ? paidInvoice : { ...paidInvoice, status: "pending", receipt: null };
  server.use(
    http.get(endpoint("users/me"), () =>
      suspended
        ? HttpResponse.json(
            { code: "AUTH_ORGANIZATION_SUSPENDED" },
            { status: 403 },
          )
        : HttpResponse.json(owner),
    ),
    http.get(endpoint("subscriptions/" + subscriptionId), () =>
      HttpResponse.json({
        ...subscription,
        graceEndsAt: paid ? null : graceEndsAt,
        cancelAt: cancelled ? "2027-02-01T00:00:00.000Z" : null,
      }),
    ),
    http.get(endpoint("invoices"), ({ request }) => {
      const filters = new URL(request.url).searchParams;
      expect(
        filters.get("organizationId") ?? filters.get("subscriptionId"),
      ).toMatch(new RegExp(orgId + "|" + subscriptionId));
      return page([invoice()]);
    }),
    http.get(endpoint("invoices/" + invoiceId), () =>
      HttpResponse.json({
        ...invoice(),
        clientName: client.name,
        lines: [],
        cash: null,
        corrections: [],
        paymentAttempt: {
          status: paid ? "succeeded" : "failed",
          method: "test",
        },
      }),
    ),
    http.post(endpoint("invoices/" + invoiceId + "/retry"), retry),
    http.post(
      endpoint("subscriptions/" + subscriptionId + "/cancel-at-term-end"),
      cancel,
    ),
  );
  const removed = await open("/client/billing");
  await screen.findByText(/Payment is overdue/);
  fireEvent.click(
    await screen.findByRole("button", { name: "View invoice 2" }),
  );
  const invoiceDrawer = within(await screen.findByRole("dialog"));
  await invoiceDrawer.findByText("The payment was declined.");
  fireEvent.click(
    invoiceDrawer.getByRole("button", { name: "Simulate successful payment" }),
  );
  await invoiceDrawer.findByRole("button", { name: "Download receipt" });
  expect(retry).toHaveBeenCalledOnce();
  fireEvent.click(invoiceDrawer.getByRole("button", { name: "Close" }));

  fireEvent.click(screen.getByRole("button", { name: "Cancel at term end" }));
  const dialog = within(
    await screen.findByRole("dialog", { name: "Cancel at term end" }),
  );
  fireEvent.click(dialog.getByRole("button", { name: "Cancel at term end" }));
  await screen.findByText(/Cancellation scheduled for/);
  expect(cancel).toHaveBeenCalledOnce();

  suspended = true;
  window.dispatchEvent(new Event("focus"));
  await screen.findByRole("heading", { name: "Sign in" });
  expect(screen.queryByText("€222.00")).toBeNull();
  expect(
    screen.getByRole("link", { name: "Recover billing access" }),
  ).toBeTruthy();
  const queryClient = removed.mock.contexts.at(-1) as QueryClient | undefined;
  expect(queryClient?.getQueriesData({ queryKey: ["billing"] })).toEqual([]);
});

it("does not load amounts for a resident opening billing directly", async () => {
  session({ ...owner, role: "client_user" });
  const billing = vi.fn(() => page([paidInvoice]));
  server.use(http.get(endpoint("invoices"), billing));
  await open("/client/billing");
  await screen.findByRole("heading", { name: "Client workspace" });
  expect(billing).not.toHaveBeenCalled();
  expect(screen.queryByRole("link", { name: "Billing" })).toBeNull();
  expect(screen.queryByText("€222.00")).toBeNull();
});

it("uses an owner recovery link and checks payment on the server", async () => {
  const token = "a".repeat(43);
  let paid = false;
  const status = { subscriptionId, renewalOn: "2025-03-01" };
  const recovery = "subscription-recovery/" + subscriptionId;
  server.use(
    http.post(
      endpoint("auth/refresh"),
      () => new HttpResponse(null, { status: 401 }),
    ),
    http.get(endpoint(recovery), ({ request }) => {
      expect(request.headers.get("authorization")).toBe("Bearer " + token);
      return HttpResponse.json({
        ...status,
        invoice: paid
          ? { ...paidInvoice, paymentAttempt: { status: "succeeded" } }
          : {
              ...paidInvoice,
              status: "pending",
              receipt: null,
              paymentAttempt: { status: "pending" },
            },
      });
    }),
    http.post(endpoint(recovery + "/checkout"), async ({ request }) => {
      expect(request.headers.get("authorization")).toBe("Bearer " + token);
      expect(await request.json()).toEqual({ testOutcome: "success" });
      paid = true;
      return HttpResponse.json({ ...status, invoice: paidInvoice });
    }),
  );
  await open(
    "/subscription-recovery?subscriptionId=" +
      subscriptionId +
      "&token=" +
      token +
      "&success=true",
  );
  await screen.findByText("Payment is pending.");
  expect(
    screen.queryByRole("heading", { name: "Payment confirmed" }),
  ).toBeNull();
  fireEvent.click(
    await screen.findByRole("button", { name: "Simulate successful payment" }),
  );
  expect(window.location.search).not.toContain(token);
  await screen.findByRole("heading", { name: "Payment confirmed" });
  expect(
    screen.getByText("Sign in to check your organization’s access."),
  ).toBeTruthy();
});

const planVersionId = crypto.randomUUID();
const northOffice = {
  ref: crypto.randomUUID(),
  name: "North Office",
  city: "Tirana",
  address: "10 Park Street",
  scope: "business" as const,
};
const southOffice = {
  ...northOffice,
  ref: crypto.randomUUID(),
  name: "South Office",
  address: "28 Park Street",
};

const officeSelection = (
  ...sites: (typeof northOffice)[]
): SubscriptionSelection => ({
  sites,
  pricing: {
    monthlyTotalCents: sites.length * 3100,
    annualTotalCents: sites.length * 31_000,
    snapshot: {
      planName: "Comfort",
      maintenanceMode: "managed",
      segmentCode: "business",
      currency: "EUR",
      basePriceCents: 0,
      sites: sites.map(({ city, address, scope }) => ({
        city,
        address,
        scope,
        staffCount: 12,
        planPriceCents: 2500,
        siteSurchargeCents: 600,
        extras: [],
        monthlyTotalCents: 3100,
      })),
    },
  },
});

const changesEndpoint = endpoint(`subscriptions/${subscriptionId}/changes`);

const quotedChange = (
  selection: SubscriptionSelection,
): SubscriptionChange => ({
  id: crypto.randomUUID(),
  subscriptionId,
  planVersionId,
  timing: "payment",
  state: "quoted",
  selection,
  termEndsAt: new Date(Date.now() + 19 * 86_400_000).toISOString(),
  expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
  proration: {
    termDays: 30,
    remainingDays: 19,
    termDifferenceCents: 3100,
    prepaidDifferenceCents: 0,
    amountCents: 1963,
  },
  invoiceId: null,
});

const officePlanCatalog = () => {
  server.use(
    http.get(endpoint("cities"), () =>
      HttpResponse.json([
        { code: "tirana", nameEn: "Tirana", nameSq: "Tiranë" },
      ]),
    ),
    http.get(endpoint("segments"), () =>
      HttpResponse.json([
        {
          code: "business",
          nameEn: "Business",
          nameSq: "Biznes",
          organizationType: "business",
        },
      ]),
    ),
    http.get(endpoint("plans"), () => HttpResponse.json([])),
  );
};

it("pays the quoted charge for a second location in the same city once", async () => {
  session(owner);
  officePlanCatalog();
  const original = officeSelection(northOffice);
  const expanded = officeSelection(northOffice, southOffice);
  let change = quotedChange(expanded);
  const changePath = `${changesEndpoint}/${change.id}`;
  const extraInvoice = {
    ...paidInvoice,
    id: crypto.randomUUID(),
    kind: "plan_change",
    totalCents: 1963,
    periods: 1,
    sequence: 3,
    renewalOn: null,
    paidThrough: null,
  };
  const quote = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({
      planVersionId,
      segmentCode: "business",
      sites: [northOffice, southOffice].map(
        ({ name, city, address, scope }) => ({
          name,
          city,
          address,
          scope,
          staffCount: 12,
          extras: {},
        }),
      ),
    });
    return HttpResponse.json(change, { status: 201 });
  });
  const accept = vi.fn(() => {
    change = {
      ...change,
      invoiceId: extraInvoice.id,
      state: "awaiting_payment",
    };
    return HttpResponse.json(change);
  });
  const pay = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({ testOutcome: "success" });
    change = { ...change, state: "applied" };
    return HttpResponse.json({
      id: extraInvoice.id,
      subscriptionId,
      billingPeriod: extraInvoice.billingPeriod,
      status: extraInvoice.status,
      currency: extraInvoice.currency,
      totalCents: extraInvoice.totalCents,
      receipt: extraInvoice.receipt,
      paymentAttempt: { id: crypto.randomUUID(), status: "succeeded" },
    });
  });
  server.use(
    http.get(endpoint(`subscriptions/${subscriptionId}`), () =>
      HttpResponse.json({
        ...subscription,
        planVersionId,
        selection: change.state === "applied" ? expanded : original,
      }),
    ),
    http.get(endpoint("invoices"), () =>
      page(
        change.state === "applied"
          ? [extraInvoice, paidInvoice]
          : [paidInvoice],
      ),
    ),
    http.get(changePath, () => HttpResponse.json(change)),
    http.post(`${changesEndpoint}/quote`, quote),
    http.post(`${changePath}/accept`, accept),
    http.post(endpoint(`invoices/${extraInvoice.id}/retry`), pay),
  );

  await open("/client/billing");
  fireEvent.click(await screen.findByRole("button", { name: "Add location" }));
  const secondAddress = within(
    screen.getByRole("group", { name: "Address 2" }),
  );
  for (const [label, value] of [
    ["Site name", southOffice.name],
    ["City", southOffice.city],
    ["Street address", southOffice.address],
    ["Staff count", "12"],
  ]) {
    fireEvent.change(secondAddress.getByLabelText(label), {
      target: { value },
    });
  }
  fireEvent.click(screen.getByRole("button", { name: "Review change" }));
  const review = within(
    await screen.findByRole("region", { name: "Review plan change" }),
  );
  expect(review.getByText("Due now").nextElementSibling?.textContent).toBe(
    "€19.63",
  );
  expect(
    review.getByText("New monthly price").nextElementSibling?.textContent,
  ).toBe("€62.00");
  const acceptButton = review.getByRole("button", {
    name: "Continue to payment",
  });
  fireEvent.click(acceptButton);
  fireEvent.click(acceptButton);

  const payButton = await review.findByRole("button", {
    name: "Simulate successful payment",
  });
  fireEvent.click(payButton);
  fireEvent.click(payButton);
  await review.findByText("Your plan change is active.");
  await waitFor(() =>
    expect(screen.getAllByText(southOffice.name)).toHaveLength(2),
  );
  expect(new URLSearchParams(location.search).get("change")).toBe(change.id);

  cleanup();
  await open(`/client/billing?change=${change.id}`);
  const restored = within(
    await screen.findByRole("region", { name: "Review plan change" }),
  );
  expect(restored.getByText("Your plan change is active.")).toBeTruthy();
  expect(
    restored.getByText("One-time charge").nextElementSibling?.textContent,
  ).toBe("€19.63");
  expect(
    restored.queryByRole("button", { name: "Simulate successful payment" }),
  ).toBeNull();
  expect(quote).toHaveBeenCalledOnce();
  expect(accept).toHaveBeenCalledOnce();
  expect(pay).toHaveBeenCalledOnce();
});

it("explains a blocked reduction and schedules it at renewal when permitted", async () => {
  session(owner);
  officePlanCatalog();
  const selection = officeSelection(northOffice);
  let change: SubscriptionChange = {
    ...quotedChange(selection),
    timing: "renewal",
    proration: null,
  };
  let hasOpenJobs = true;
  const changePath = `${changesEndpoint}/${change.id}`;
  const accept = vi.fn(() => {
    change = { ...change, state: "scheduled" };
    return HttpResponse.json(change);
  });
  server.use(
    http.get(endpoint(`subscriptions/${subscriptionId}`), () =>
      HttpResponse.json({
        ...subscription,
        planVersionId,
        selection: officeSelection(northOffice, southOffice),
      }),
    ),
    http.get(endpoint("invoices"), () => page([paidInvoice])),
    http.get(changePath, () => HttpResponse.json(change)),
    http.post(`${changesEndpoint}/quote`, async ({ request }) => {
      expect(await request.json()).toMatchObject({
        sites: [{ name: northOffice.name }],
      });
      return hasOpenJobs
        ? HttpResponse.json({ code: "PLAN_OPEN_WORK_ORDERS" }, { status: 409 })
        : HttpResponse.json(change, { status: 201 });
    }),
    http.post(`${changePath}/accept`, accept),
  );

  await open("/client/billing");
  fireEvent.click(
    await screen.findByRole("button", { name: "Change locations or plan" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Remove address 2" }));
  fireEvent.click(screen.getByRole("button", { name: "Review change" }));
  await screen.findByText(
    "Resolve open work orders before reducing coverage or changing modes.",
  );
  expect(accept).not.toHaveBeenCalled();

  hasOpenJobs = false;
  fireEvent.click(screen.getByRole("button", { name: "Review change" }));
  const review = within(
    await screen.findByRole("region", { name: "Review plan change" }),
  );
  expect(review.queryByText("Due now")).toBeNull();
  fireEvent.click(review.getByRole("button", { name: "Schedule at renewal" }));
  await review.findByText(/Change scheduled for renewal on/);
  expect(accept).toHaveBeenCalledOnce();
  expect(screen.getByText(southOffice.name)).toBeTruthy();
});
