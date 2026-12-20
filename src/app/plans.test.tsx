import { fireEvent, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { afterEach, expect, it, vi } from "vitest";
import type {
  City,
  Plan,
  PlanDraft,
  Segment,
} from "@/features/plans/plan-model";
import { server } from "@/test/setup";

const endpoint = (path: string) => new URL(path, location.origin).href;
const published: Plan = {
  id: "4e4d07eb-9d48-4cc1-a46f-6bd53089a588",
  code: "comfort",
  name: "Comfort",
  version: 1,
  maintenanceMode: "managed",
  status: "published",
  billingIntervalMonths: 1,
  basePriceCents: 0,
  domusCareDispatch: true,
  segmentCodes: ["business"],
  sitePricing: { includedSites: 0, extraSitePriceCents: 2500 },
  limits: {
    maxNodes: null,
    maxTechnicians: null,
    maxNodesPerSite: 500,
    visitsPerSitePerYear: 4,
    registeredAcUnitsPerSite: null,
    acCleaningsPerSitePerYear: null,
  },
  categoryCoverage: [
    { categoryCode: "plumbing", covered: true, emergencyOnly: false },
  ],
  itemCoverage: [],
  serviceHours: [
    {
      isoWeekday: 1,
      opensAt: "08:00:00",
      closesAt: "20:00:00",
      timeZone: "Europe/Tirane",
    },
  ],
  addOns: [
    {
      code: "heating",
      nameEn: "Heating",
      nameSq: "Ngrohje",
      priceCents: null,
      requiredCategoryCode: "hvac",
      segmentCodes: [],
      extendsHours24x7: false,
    },
  ],
};
const draftId = "adec7905-b781-4f91-bbec-5c9b7cd1f850";
const business: Segment = {
  code: "business",
  nameEn: "Business",
  nameSq: "Biznes",
  organizationType: "business",
};

const openPlans = async (
  role: "platform_admin" | "dispatcher" = "platform_admin",
) => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_PROPERTY_URL", "");
  vi.resetModules();
  window.history.replaceState(null, "", "/admin/plans");
  const { default: App } = await import("@/app/app");
  const { i18n } = await import("@/lib/i18n");
  await i18n.changeLanguage("en");

  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), () =>
      HttpResponse.json({ accessToken: "test-token" }),
    ),
    http.get(endpoint("/api/v1/users/me"), () =>
      HttpResponse.json({
        userId: crypto.randomUUID(),
        orgId: null,
        email: "admin@example.test",
        fullName: "Platform User",
        phone: null,
        skills: [],
        unitIds: [],
        role,
        active: true,
        language: "en",
      }),
    ),
    http.get(endpoint("/api/v1/registration-requests"), () =>
      HttpResponse.json({
        data: [],
        meta: { page: 1, pageSize: 1, total: 0, totalPages: 0 },
      }),
    ),
    http.get(endpoint("/api/property/catalog/categories"), () =>
      HttpResponse.json([]),
    ),
    http.get(endpoint("/api/property/catalog/item-types"), () =>
      HttpResponse.json([]),
    ),
  );

  render(<App />);
};

afterEach(() => vi.unstubAllEnvs());

it("saves changed plan terms as a draft and shows the old and new values before publishing", async () => {
  let versions = [published];
  const save = vi.fn(async ({ request }: { request: Request }) => {
    expect(request.headers.get("authorization")).toBe("Bearer test-token");
    const body: PlanDraft = await request.json();
    expect(body).toMatchObject({
      code: published.code,
      name: published.name,
      basePriceCents: 0,
      sitePricing: { includedSites: 0, extraSitePriceCents: 3050 },
      limits: { maxNodesPerSite: 600, visitsPerSitePerYear: 4 },
      categoryCoverage: [
        { categoryCode: "plumbing", covered: true, emergencyOnly: true },
      ],
      itemCoverage: [
        {
          itemTypeId: "000000000000000000000001",
          covered: true,
          emergencyOnly: false,
        },
      ],
      serviceHours: [
        {
          isoWeekday: 1,
          opensAt: "08:00:00",
          closesAt: "21:00:00",
          timeZone: "Europe/Tirane",
        },
      ],
      addOns: [
        {
          code: "heating",
          nameEn: "Central heating",
          nameSq: "Ngrohje qendrore",
        },
      ],
    });
    const draft: Plan = {
      ...published,
      ...body,
      id: draftId,
      status: "draft",
      version: 2,
    };
    versions = [draft, published];
    return HttpResponse.json(draft, { status: 201 });
  });
  const publish = vi.fn(() => {
    versions = versions.map((plan) => ({
      ...plan,
      status: plan.id === draftId ? "published" : "archived",
    }));
    return HttpResponse.json(versions[0]);
  });

  server.use(
    http.get(endpoint("/api/v1/plans/versions"), () =>
      HttpResponse.json(versions),
    ),
    http.get(endpoint("/api/v1/segments"), () => HttpResponse.json([business])),
    http.get(endpoint("/api/v1/cities"), () => HttpResponse.json([])),
    http.post(endpoint("/api/v1/plans"), save),
    http.post(endpoint(`/api/v1/plans/${draftId}/publish`), publish),
  );
  await openPlans();

  fireEvent.click(
    await screen.findByRole("button", { name: "Create new version" }),
  );
  await screen.findByRole("heading", { name: "Create new version" });
  const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fill("Price per extra address (€)", "30,50");
  fill("Layout nodes per site", "600");
  fill("Coverage", "emergency");
  fill("Closes (HH:mm)", "21:00");
  fill("English name", "Central heating");
  fill("Albanian name", "Ngrohje qendrore");
  fireEvent.click(screen.getByRole("button", { name: "Add item coverage" }));
  fill("Item type ID", "000000000000000000000001");
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

  fireEvent.click(
    await screen.findByRole("button", { name: "Review and publish" }),
  );
  const review = within(
    await screen.findByRole("dialog", { name: "Review and publish" }),
  );
  expect(review.getByText("€25.00")).toBeTruthy();
  expect(review.getByText("€30.50")).toBeTruthy();
  expect(review.getByText(/Ngrohje qendrore/)).toBeTruthy();
  expect(review.getByText(/21:00:00/)).toBeTruthy();
  expect(save).toHaveBeenCalledOnce();
  expect(publish).not.toHaveBeenCalled();

  fireEvent.click(review.getByRole("button", { name: "Publish version" }));
  await screen.findByText("Plan version published.");
  expect(within(screen.getByRole("table")).getByText("Archived")).toBeTruthy();
  expect(publish).toHaveBeenCalledOnce();
});

it("creates a bilingual city and edits a bilingual customer segment", async () => {
  let cities: City[] = [];
  let segment = business;
  const createCity = vi.fn(async ({ request }: { request: Request }) => {
    const body: City = await request.json();
    expect(body).toEqual({
      code: "tirana",
      nameEn: "Tirana",
      nameSq: "Tiranë",
    });
    cities = [body];
    return HttpResponse.json(body, { status: 201 });
  });
  const editSegment = vi.fn(async ({ request }: { request: Request }) => {
    const body = await request.json();
    expect(body).toEqual({
      nameEn: "Commercial",
      nameSq: "Komercial",
      organizationType: "business",
    });
    segment = { ...segment, ...body };
    return HttpResponse.json(segment);
  });

  server.use(
    http.get(endpoint("/api/v1/plans/versions"), () => HttpResponse.json([])),
    http.get(endpoint("/api/v1/segments"), () => HttpResponse.json([segment])),
    http.get(endpoint("/api/v1/cities"), () => HttpResponse.json(cities)),
    http.post(endpoint("/api/v1/cities"), createCity),
    http.patch(endpoint("/api/v1/segments/business"), editSegment),
  );
  await openPlans();

  fireEvent.click(await screen.findByRole("button", { name: "Cities" }));
  fireEvent.click(await screen.findByRole("button", { name: "Add city" }));
  const city = within(await screen.findByRole("dialog", { name: "Add city" }));
  fireEvent.change(city.getByLabelText("Code"), {
    target: { value: "tirana" },
  });
  fireEvent.change(city.getByLabelText("English name"), {
    target: { value: "Tirana" },
  });
  fireEvent.change(city.getByLabelText("Albanian name"), {
    target: { value: "Tiranë" },
  });
  fireEvent.click(city.getByRole("button", { name: "Save" }));
  await within(screen.getByRole("table")).findByText("Tiranë");

  fireEvent.click(screen.getByRole("button", { name: "Customer segments" }));
  fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
  const editor = within(await screen.findByRole("dialog", { name: "Edit" }));
  fireEvent.change(editor.getByLabelText("English name"), {
    target: { value: "Commercial" },
  });
  fireEvent.change(editor.getByLabelText("Albanian name"), {
    target: { value: "Komercial" },
  });
  fireEvent.click(editor.getByRole("button", { name: "Save" }));
  await within(screen.getByRole("table")).findByText("Komercial");

  expect(createCity).toHaveBeenCalledOnce();
  expect(editSegment).toHaveBeenCalledOnce();
});

it("redirects dispatchers away from plan administration", async () => {
  const versions = vi.fn(() => HttpResponse.json([]));
  server.use(
    http.get(endpoint("/api/v1/plans/versions"), versions),
    http.get(endpoint("/api/v1/users"), () =>
      HttpResponse.json({
        data: [],
        meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 },
      }),
    ),
  );
  await openPlans("dispatcher");

  await screen.findByRole("heading", { name: /dispatch/i });
  expect(location.pathname).toBe("/dispatch");
  expect(screen.queryByRole("link", { name: "Plans" })).toBeNull();
  expect(versions).not.toHaveBeenCalled();
});
