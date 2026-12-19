import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { Plan } from "@/features/plans/plan-model";
import type { QuoteInput } from "@/features/registration/registration-quote";
import { server } from "@/test/setup";

const endpoint = (path: string) =>
  new URL("/api/v1/" + path, window.location.origin).href;
const requestId = "e96b9c14-34aa-4e67-8459-d2956e207fc4";
const comfort: Plan = {
  id: "69463f5c-e74a-4520-a4ec-a38f30597bc1",
  code: "comfort",
  name: "Comfort",
  version: 2,
  maintenanceMode: "managed",
  status: "published",
  billingIntervalMonths: 1,
  basePriceCents: 0,
  domusCareDispatch: true,
  segmentCodes: ["business", "private"],
  sitePricing: { includedSites: 0, extraSitePriceCents: 2500 },
  limits: null,
  categoryCoverage: [],
  itemCoverage: [],
  serviceHours: [],
  addOns: [],
};

const catalog = () => {
  server.use(
    http.post(
      endpoint("auth/refresh"),
      () => new HttpResponse(null, { status: 401 }),
    ),
    http.get(endpoint("segments"), () =>
      HttpResponse.json([
        {
          code: "private",
          nameEn: "Private home",
          nameSq: "Shtëpi private",
          organizationType: "private",
        },
        {
          code: "business",
          nameEn: "Business",
          nameSq: "Biznes",
          organizationType: "business",
        },
        {
          code: "university",
          nameEn: "University",
          nameSq: "Universitet",
          organizationType: "business",
        },
      ]),
    ),
    http.get(endpoint("cities"), () =>
      HttpResponse.json([
        { code: "tirana", nameEn: "Tirana", nameSq: "Tiranë" },
      ]),
    ),
  );
};

const quoteResponse = (
  plan: Plan,
  sites: QuoteInput["sites"],
  monthlyTotalCents: number,
  id = crypto.randomUUID(),
) =>
  HttpResponse.json(
    {
      id,
      planVersionId: plan.id,
      monthlyTotalCents,
      annualTotalCents: monthlyTotalCents * 10,
      expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
      snapshot: {
        planName: plan.name,
        currency: "EUR",
        basePriceCents: 0,
        sites: sites.map((site) => ({
          city: site.city,
          address: site.address,
          scope: site.scope,
          planPriceCents: plan.sitePricing?.extraSitePriceCents,
          siteSurchargeCents:
            site.scope === "business"
              ? Number(site.staffCount) > 20
                ? 1600
                : 600
              : 0,
          extras: site.extras?.urgent
            ? [{ code: "urgent", quantity: 1, unitPriceCents: 600 }]
            : [],
          monthlyTotalCents:
            sites.length === 1
              ? monthlyTotalCents
              : site.staffCount === 22
                ? 4700
                : 3700,
        })),
      },
    },
    { status: 201 },
  );

const openRegistration = async () => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.resetModules();
  window.history.replaceState(null, "", "/register");
  const { default: App } = await import("@/app/app");
  const { i18n } = await import("@/lib/i18n");
  await i18n.changeLanguage("en");
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
};

afterEach(() => vi.unstubAllEnvs());

it("requotes two business addresses in one city and verifies the applicant email", async () => {
  let quoteId: string;
  const register = vi.fn(async ({ request }: { request: Request }) => {
    const registration = await request.json();
    expect(registration).toMatchObject({
      organizationType: "business",
      maintenanceMode: "managed",
      fullName: "Business Applicant",
      organizationName: "Applicant Company",
      businessNumber: "00124",
      quoteId,
      billingPeriod: "annual",
      sites: [
        {
          name: "North office",
          city: "Tirana",
          address: "10 Park Street",
          scope: "business",
        },
        {
          name: "South office",
          city: "Tirana",
          address: "20 Park Street",
          scope: "business",
        },
      ],
    });
    expect(registration).not.toHaveProperty("planVersionId");
    expect(registration).not.toHaveProperty("monthlyTotalCents");
    if (register.mock.calls.length === 1) {
      return HttpResponse.json({ code: "EMAIL_IN_USE" }, { status: 409 });
    }
    return HttpResponse.json(
      {
        id: requestId,
        status: "pending_verification",
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
      },
      { status: 201 },
    );
  });
  const verify = vi.fn(async ({ request }: { request: Request }) => {
    const body = await request.json();
    if (verify.mock.calls.length === 1) {
      expect(body).toEqual({ code: "111111" });
      return HttpResponse.json(
        { code: "VERIFICATION_CODE_INVALID" },
        { status: 400 },
      );
    }
    expect(body).toEqual({ code: "012345" });
    return HttpResponse.json({ id: requestId, status: "pending" });
  });

  const quote = vi.fn(async ({ request }: { request: Request }) => {
    const body = (await request.json()) as QuoteInput;
    expect(body).toEqual({
      planVersionId: comfort.id,
      buyerEmail:
        quote.mock.calls.length < 3
          ? "existing@example.test"
          : "applicant@example.test",
      segmentCode: "business",
      sites: [
        {
          city: "Tirana",
          address: "10 Park Street",
          scope: "business",
          staffCount: quote.mock.calls.length === 1 ? 12 : 22,
          extras: { urgent: true },
        },
        {
          city: "Tirana",
          address: "20 Park Street",
          scope: "business",
          staffCount: 8,
          extras: { urgent: true },
        },
      ],
    });
    const responseId = crypto.randomUUID();
    quoteId = responseId;
    return quoteResponse(
      comfort,
      body.sites,
      body.sites[0].staffCount === 12 ? 7400 : 8400,
      responseId,
    );
  });

  catalog();
  server.use(
    http.get(endpoint("plans"), ({ request }) => {
      expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({
        mode: "managed",
        segment: "business",
      });
      return HttpResponse.json([comfort]);
    }),
    http.post(endpoint("quotes"), quote),
    http.post(endpoint("registration-requests"), register),
    http.post(
      endpoint("registration-requests/" + requestId + "/verify"),
      verify,
    ),
  );

  await openRegistration();
  await screen.findByRole("heading", { name: "Request an account" });
  fireEvent.click(screen.getByRole("radio", { name: /^Business/ }));
  fireEvent.click(screen.getByRole("radio", { name: /^Managed/ }));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { name: "Contact details" });
  expect(screen.queryByLabelText("Building name")).toBeNull();

  const fill = (label: string, value: string) => {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  };

  fill("Full name", "Business Applicant");
  fill("Email", "existing@example.test");
  fill("Company name", "Applicant Company");
  fill("Company number", "00124");
  const businessType = await screen.findByLabelText("Business type");
  expect(
    within(businessType).getByRole("option", { name: "University" }),
  ).toBeTruthy();
  fireEvent.change(businessType, { target: { value: "business" } });
  fireEvent.click(screen.getByRole("button", { name: "Add address" }));

  for (const [index, name, city, street, count] of [
    [1, "North office", "Tirana", "10 Park Street", "12"],
    [2, "South office", "Tiranë", "20 Park Street", "8"],
  ] as const) {
    const address = within(
      screen.getByRole("group", { name: "Address " + index }),
    );
    fireEvent.change(address.getByLabelText("Site name"), {
      target: { value: name },
    });
    fireEvent.change(address.getByLabelText("City"), {
      target: { value: city },
    });
    fireEvent.change(address.getByLabelText("Street address"), {
      target: { value: street },
    });
    fireEvent.change(address.getByLabelText("Staff count"), {
      target: { value: count },
    });
  }

  fireEvent.click(await screen.findByRole("radio", { name: /^Comfort/ }));
  for (const label of [
    "Add-ons for North office",
    "Add-ons for South office",
  ]) {
    const addOns = within(screen.getByRole("group", { name: label }));
    fireEvent.change(addOns.getByLabelText("Response option"), {
      target: { value: "urgent" },
    });
  }

  await screen.findByText("€74.00", { exact: true });
  expect(
    screen.getByRole("heading", { name: "10 Park Street, Tirana" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("heading", { name: "20 Park Street, Tirana" }),
  ).toBeTruthy();
  expect(screen.getAllByText("Urgent response × 1")).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Billing period"), {
    target: { value: "annual" },
  });
  expect(screen.getByText("€740.00")).toBeTruthy();

  const firstAddress = within(screen.getByRole("group", { name: "Address 1" }));
  fireEvent.change(firstAddress.getByLabelText("Staff count"), {
    target: { value: "22" },
  });
  expect(screen.queryByText("€740.00")).toBeNull();
  await screen.findByText("€840.00");
  expect(quote).toHaveBeenCalledTimes(2);

  fireEvent.click(
    screen.getByRole("button", { name: "Send verification code" }),
  );
  const emailError = await screen.findByText(
    "This email is already linked to an account or an open request.",
  );
  expect(
    screen.getByLabelText("Email").getAttribute("aria-describedby"),
  ).toContain(emailError.id);

  fill("Email", "applicant@example.test");
  await screen.findByText("€840.00");
  expect(quote).toHaveBeenCalledTimes(3);
  fireEvent.click(
    screen.getByRole("button", { name: "Send verification code" }),
  );
  await screen.findByRole("heading", { name: "Verify your email" });
  expect(new URLSearchParams(window.location.search).get("requestId")).toBe(
    requestId,
  );
  const resend = screen.getByRole<HTMLButtonElement>("button", {
    name: /Resend in \d+ seconds/,
  });
  expect(resend.disabled).toBe(true);

  fill("Verification code", "111111");
  fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
  const codeError = await screen.findByText(
    /The verification code is incorrect/,
  );
  expect(
    screen.getByLabelText("Verification code").getAttribute("aria-describedby"),
  ).toContain(codeError.id);
  fill("Verification code", "012345");
  fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
  await screen.findByRole("heading", { name: "Request submitted" });
  expect(verify).toHaveBeenCalledTimes(2);

  const resendFromLink = vi.fn(() =>
    HttpResponse.json(
      { code: "VERIFICATION_RESEND_RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": "45" } },
    ),
  );
  server.use(
    http.post(
      endpoint("registration-requests/" + requestId + "/resend-code"),
      resendFromLink,
    ),
  );
  await act(async () => {
    window.history.pushState(null, "", "/verify-email?requestId=" + requestId);
  });
  await screen.findByRole("heading", { name: "Verify your email" });
  fireEvent.click(screen.getByRole("button", { name: "Resend code" }));
  const retry = await screen.findByRole<HTMLButtonElement>("button", {
    name: /Resend in 45 seconds/,
  });
  expect(retry.disabled).toBe(true);
  expect(resendFromLink).toHaveBeenCalledOnce();
});

it("refreshes eligibility when a selected plan is retired before quoting", async () => {
  catalog();
  const replacement: Plan = {
    ...comfort,
    id: "ec0ea101-a7f7-43a1-af14-2f8434647cd5",
    code: "plus",
    name: "Plus",
    sitePricing: { includedSites: 0, extraSitePriceCents: 3900 },
  };
  const archived = {
    ...comfort,
    id: "c4e44f3a-fa50-4154-8971-b424fc2a238f",
    name: "Retired plan",
    status: "archived",
  };
  let retired = false;
  const plans = vi.fn(() =>
    HttpResponse.json(
      retired
        ? [{ ...comfort, status: "archived" }, archived, replacement]
        : [comfort, archived, replacement],
    ),
  );
  const registration = vi.fn(() => HttpResponse.json({}, { status: 500 }));
  server.use(
    http.get(endpoint("plans"), plans),
    http.post(endpoint("registration-requests"), registration),
    http.post(endpoint("quotes"), async ({ request }) => {
      const body = (await request.json()) as QuoteInput;
      if (body.planVersionId === comfort.id) {
        retired = true;
        return HttpResponse.json(
          { code: "QUOTE_PLAN_NOT_AVAILABLE" },
          { status: 404 },
        );
      }
      expect(body.planVersionId).toBe(replacement.id);
      return quoteResponse(replacement, body.sites, 3900);
    }),
  );

  await openRegistration();
  await screen.findByRole("heading", { name: "Request an account" });
  fireEvent.click(screen.getByRole("radio", { name: /^Private client/ }));
  fireEvent.click(screen.getByRole("radio", { name: /^Managed/ }));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { name: "Contact details" });

  for (const [label, value] of [
    ["Full name", "Applicant"],
    ["Email", "buyer@example.test"],
    ["Site name", "Home"],
    ["City", "Tirana"],
    ["Street address", "15 Main Road"],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }

  const plan = await screen.findByRole("radio", { name: /^Comfort/ });
  expect(screen.queryByRole("radio", { name: /^Retired plan/ })).toBeNull();
  fireEvent.click(plan);
  await screen.findByText(/The selected plan is no longer available/);
  expect(screen.queryByRole("radio", { name: /^Comfort/ })).toBeNull();
  expect(plans.mock.calls.length).toBeGreaterThan(1);
  fireEvent.click(
    screen.getByRole("button", { name: "Send verification code" }),
  );
  expect(registration).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("radio", { name: /^Plus/ }));
  await screen.findByRole("heading", { name: "Your quote" });
  expect(screen.getByText("Monthly total")).toBeTruthy();
  expect(screen.getByLabelText("Street address")).toHaveProperty(
    "value",
    "15 Main Road",
  );
});

it("submits for custom review when the selected segment has no offers", async () => {
  catalog();
  const register = vi.fn(async ({ request }: { request: Request }) => {
    const input = await request.json();
    expect(input).toMatchObject({
      email: "buyer@example.test",
      sites: [
        {
          name: "Home",
          city: "Tirana",
          address: "15 Main Road",
          scope: "home",
        },
      ],
    });
    expect(input).not.toHaveProperty("quoteId");
    expect(input).not.toHaveProperty("billingPeriod");
    return HttpResponse.json(
      {
        id: requestId,
        status: "pending_verification",
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
      },
      { status: 201 },
    );
  });
  server.use(
    http.get(endpoint("plans"), () => HttpResponse.json([])),
    http.post(endpoint("registration-requests"), register),
    http.post(endpoint("registration-requests/" + requestId + "/verify"), () =>
      HttpResponse.json({ id: requestId, status: "pending" }),
    ),
  );

  await openRegistration();
  fireEvent.click(
    await screen.findByRole("radio", { name: /^Private client/ }),
  );
  fireEvent.click(screen.getByRole("radio", { name: /^Managed/ }));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByText(/This request needs a custom quote/);

  for (const [label, value] of [
    ["Full name", "Applicant"],
    ["Email", "buyer@example.test"],
    ["Site name", "Home"],
    ["City", "Tirana"],
    ["Street address", "15 Main Road"],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(
    screen.getByRole("button", { name: "Send verification code" }),
  );
  fireEvent.change(await screen.findByLabelText("Verification code"), {
    target: { value: "012345" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
  await screen.findByText(/Your request needs a custom review/);
  expect(window.location.pathname).toBe("/register");
  expect(register).toHaveBeenCalledOnce();
});
