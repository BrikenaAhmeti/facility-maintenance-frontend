import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { afterEach, expect, it, vi } from "vitest";
import type { LayoutNode } from "@/features/layout/layout-model";
import type { Person } from "@/features/people/people-model";
import { reportingDates } from "@/features/reporting/reporting-model";
import type { WorkOrder } from "@/features/work-orders/work-order-model";
import { server } from "@/test/setup";

const identity = "*/api/v1";
const property = "*/api/property";
const maintenance = "*/api/maintenance";
const workOrders = maintenance + "/work-orders";
const orgId = crypto.randomUUID();
const createdAt = "2026-01-05T10:00:00.000Z";
const category = {
  code: "electrical",
  name: { en: "Electrical", sq: "Elektrike" },
};
const city = { code: "tirana", nameEn: "Tirana", nameSq: "Tiranë" };
const metrics = {
  total: 0,
  open: 0,
  overdue: 0,
  urgent: 0,
  workload: 0,
  averageFirstAcknowledgementMinutes: null,
  averageCompletionMinutes: null,
};
let clearSession: (() => void) | undefined;

const person = (fullName: string, role: Person["role"]): Person => ({
  userId: crypto.randomUUID(),
  orgId: role.startsWith("client_") ? orgId : null,
  fullName,
  role,
  email: "member@example.test",
  phone: null,
  language: "en",
  skills: [category.code],
  cityCodes: [city.code],
  allSkills: false,
  manageMaintenance: false,
  unitIds: [],
  active: true,
  status: "active",
  createdAt,
});

const site = (id: string, name: string): LayoutNode => ({
  id: id.padStart(24, "0"),
  parentId: null,
  type: "location",
  name,
  address: id + " Main Street",
  siteRef: crypto.randomUUID(),
  city: city.code,
  isUnit: false,
  covered: true,
  effectiveCovered: true,
  children: [],
});

const order = (
  number: string,
  title: string,
  fields: Partial<WorkOrder> = {},
): WorkOrder => ({
  id: crypto.randomUUID(),
  number,
  title,
  description: title,
  clientId: orgId,
  reporterId: crypto.randomUUID(),
  assigneeId: null,
  locationPath: [{ name: "Hallway" }],
  category: category.code,
  city: city.code,
  elapsedMinutes: 25,
  createdAt,
  dueAt: "2026-01-05T12:00:00.000Z",
  acknowledgedAt: null,
  priority: "normal",
  status: "reported",
  team: "platform",
  ...fields,
});

const page = <T,>(rows: T[], filters = new URLSearchParams()) => {
  const index = Number(filters.get("page") ?? 1);
  const pageSize = Number(filters.get("pageSize") ?? 10);
  const from = (index - 1) * pageSize;
  return HttpResponse.json({
    data: rows.slice(from, from + pageSize),
    meta: {
      page: index,
      pageSize,
      total: rows.length,
      totalPages: Math.ceil(rows.length / pageSize),
    },
  });
};

const open = async (path: string, user: Person, people: Person[] = []) => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_MAINTENANCE_URL", "");
  vi.stubEnv("VITE_PROPERTY_URL", "");
  vi.resetModules();
  window.history.replaceState(null, "", path);
  const { default: App } = await import("@/app/app");
  const { setAccessToken } = await import("@/lib/api-client");
  const { i18n } = await import("@/lib/i18n");
  clearSession = () => setAccessToken(null);
  await i18n.changeLanguage("en");
  server.use(
    http.post(identity + "/auth/refresh", () =>
      HttpResponse.json({ accessToken: "test-token" }),
    ),
    http.get(identity + "/users/me", () => HttpResponse.json(user)),
    http.get(identity + "/users", ({ request }) => {
      const filters = new URL(request.url).searchParams;
      const role = filters.get("role");
      return page(
        people.filter((entry) => !role || entry.role === role),
        filters,
      );
    }),
    http.get(identity + "/cities", () => HttpResponse.json([city])),
    http.get(identity + "/registration-requests", () => page([])),
    http.get(property + "/catalog/categories", () =>
      HttpResponse.json([category]),
    ),
    http.get(workOrders + "/dispatch-notices", () => HttpResponse.json([])),
  );
  render(<App />);
};

afterEach(() => {
  clearSession?.();
  vi.unstubAllEnvs();
});

it("filters two technicians across two sites and keeps the filters in the URL", async () => {
  const admin = person("Platform admin", "platform_admin");
  const east = site("1", "East workshop");
  const west = site("2", "West workshop");
  const first = person("Arta Xhafa", "our_technician");
  const second = person("Beni Deda", "our_technician");
  const reporter = person("Elma Basha", "client_admin");
  const tickets = [
    order("WO-2026-00001", "East socket", {
      siteRef: east.siteRef,
      assigneeId: first.userId,
      reporterId: reporter.userId,
      status: "assigned",
      locationPath: [{ name: east.name }],
    }),
    order("WO-2026-00002", "West socket", {
      siteRef: west.siteRef,
      assigneeId: second.userId,
      reporterId: reporter.userId,
      status: "assigned",
      locationPath: [{ name: west.name }],
    }),
  ];
  const parameters = (request: Request) => new URL(request.url).searchParams;
  const matches = (filters: URLSearchParams) =>
    tickets.filter((ticket) => {
      const staff = filters.get("assigneeIds")?.split(",");
      const siteRef = filters.get("siteRef");
      return (
        (!staff || staff.includes(ticket.assigneeId ?? "")) &&
        (!siteRef || ticket.siteRef === siteRef)
      );
    });
  const list = vi.fn((filters: URLSearchParams) =>
    page(matches(filters), filters),
  );
  const technicians = vi.fn((filters: URLSearchParams) =>
    HttpResponse.json(
      matches(filters).map(({ assigneeId }) => ({
        ...metrics,
        userId: assigneeId,
        workload: 1,
        averageFirstAcknowledgementMinutes: 12,
      })),
    ),
  );
  const sites = vi.fn(() => HttpResponse.json([east, west]));
  server.use(
    http.get(identity + "/clients", () =>
      page([
        {
          id: orgId,
          name: "Tirana Workshop",
          type: "business",
          maintenanceMode: "managed",
          status: "active",
          businessNumber: null,
          buildingName: null,
          unitCount: null,
          createdAt,
        },
      ]),
    ),
    http.get(property + "/nodes", ({ request }) => {
      expect(parameters(request).get("clientId")).toBe(orgId);
      return sites();
    }),
    http.get(workOrders, ({ request }) => list(parameters(request))),
    http.get(maintenance + "/dashboard/technicians", ({ request }) =>
      technicians(parameters(request)),
    ),
  );

  await open("/reports", admin, [first, second, reporter]);
  const filters = within(
    await screen.findByRole("form", { name: "Report filters" }),
  );
  await filters.findByRole("option", { name: "Tirana Workshop" });
  const staff = [first.userId, second.userId].sort();
  expect(
    filters.getByLabelText<HTMLSelectElement>("Maintenance mode").value,
  ).toBe("managed");
  fireEvent.change(filters.getByLabelText("Client"), {
    target: { value: orgId },
  });
  await filters.findByRole("option", { name: east.name });
  await filters.findByRole("option", { name: west.name });
  fireEvent.change(filters.getByLabelText("City"), {
    target: { value: city.code },
  });
  fireEvent.change(filters.getByLabelText("Reporter"), {
    target: { value: reporter.userId },
  });
  fireEvent.change(filters.getByLabelText("Category"), {
    target: { value: category.code },
  });
  fireEvent.change(filters.getByLabelText("Status"), {
    target: { value: "assigned" },
  });
  fireEvent.change(filters.getByLabelText("Reported from"), {
    target: { value: "2026-01-01" },
  });
  fireEvent.change(filters.getByLabelText("Reported through"), {
    target: { value: "2026-01-31" },
  });
  fireEvent.change(filters.getByLabelText("Minimum elapsed time (min)"), {
    target: { value: "15" },
  });
  fireEvent.change(filters.getByLabelText("Maximum elapsed time (min)"), {
    target: { value: "40" },
  });
  fireEvent.click(
    await filters.findByRole("checkbox", { name: first.fullName }),
  );
  fireEvent.click(filters.getByRole("checkbox", { name: second.fullName }));
  fireEvent.click(filters.getByRole("button", { name: "Apply filters" }));
  const expected = {
    mode: "managed",
    clientId: orgId,
    city: city.code,
    reporterId: reporter.userId,
    category: category.code,
    status: "assigned",
    from: "2026-01-01",
    to: "2026-01-31",
    minElapsedMinutes: "15",
    maxElapsedMinutes: "40",
    assigneeIds: staff.join(","),
  };
  await waitFor(() =>
    expect(Object.fromEntries(list.mock.lastCall![0])).toMatchObject(expected),
  );
  await waitFor(() =>
    expect(Object.fromEntries(technicians.mock.lastCall![0])).toEqual(expected),
  );
  expect(new URLSearchParams(location.search).get("assigneeIds")).toBe(
    JSON.stringify(staff),
  );
  const results = within(screen.getByRole("table", { name: "Report results" }));
  await results.findByRole("row", {
    name: new RegExp("East socket.*" + first.fullName),
  });
  await results.findByRole("row", {
    name: new RegExp("West socket.*" + second.fullName),
  });

  const applied = within(screen.getByRole("form", { name: "Report filters" }));
  fireEvent.change(applied.getByLabelText("Site"), {
    target: { value: west.siteRef },
  });
  fireEvent.click(applied.getByRole("button", { name: "Apply filters" }));
  await waitFor(() =>
    expect(Object.fromEntries(technicians.mock.lastCall![0])).toEqual({
      ...expected,
      siteRef: west.siteRef,
    }),
  );
  await results.findByText("West socket");
  expect(results.queryByText("East socket")).toBeNull();
  expect(new URLSearchParams(location.search).get("siteRef")).toBe(
    west.siteRef,
  );
  const workloads = within(
    screen.getByRole("table", { name: "Technician workload" }),
  );
  await workloads.findByRole("row", { name: /^Beni Deda 1 12/ });
  expect(workloads.queryByText(first.fullName)).toBeNull();
});

it("keeps client reports scoped even with another client in the URL", async () => {
  const own = person("Client admin", "client_admin");
  const outside = {
    ...person("Foreign technician", "client_technician"),
    orgId: crypto.randomUUID(),
  };
  const clients = vi.fn(() => page([]));
  const scope = vi.fn();
  server.use(
    http.get(identity + "/clients", clients),
    http.get(property + "/nodes", ({ request }) => {
      scope("sites", new URL(request.url).searchParams.get("clientId"));
      return HttpResponse.json([]);
    }),
    http.get(workOrders, ({ request }) => {
      const filters = new URL(request.url).searchParams;
      scope("work orders", filters.get("clientId"), filters.get("mode"));
      return page([order("WO-2026-00001", "Own repair")], filters);
    }),
    http.get(maintenance + "/dashboard/technicians", ({ request }) => {
      const filters = new URL(request.url).searchParams;
      scope("technicians", filters.get("clientId"), filters.get("mode"));
      return HttpResponse.json([]);
    }),
  );

  await open("/reports?clientId=" + outside.orgId + "&mode=all", own, [
    own,
    outside,
  ]);
  await screen.findByText("Own repair");
  await screen.findByRole("option", { name: own.fullName });
  expect(screen.queryByRole("checkbox", { name: outside.fullName })).toBeNull();
  expect(screen.queryByRole("combobox", { name: "Client" })).toBeNull();
  expect(clients).not.toHaveBeenCalled();
  expect(scope).toHaveBeenCalledWith("work orders", orgId, null);
  expect(scope).toHaveBeenCalledWith("technicians", orgId, null);
  expect(scope).toHaveBeenCalledWith("sites", orgId);
});

it("opens a filtered work order list from an accessible category chart", async () => {
  const admin = person("Platform admin", "platform_admin");
  const dates = reportingDates(new Date());
  const fixture = order("WO-2026-00003", "Repair circuit breaker");
  const list = vi.fn((filters: URLSearchParams) =>
    page(
      filters.get("category") === category.code &&
        filters.get("month") === dates.month
        ? [fixture]
        : [],
      filters,
    ),
  );
  server.use(
    http.get(maintenance + "/dashboard/summary", ({ request }) => {
      const filters = new URL(request.url).searchParams;
      const total = filters.has("day") ? 1 : filters.has("month") ? 2 : 3;
      expect(filters.get("mode")).toBe("managed");
      return HttpResponse.json({ ...metrics, total, urgent: 1, overdue: 1 });
    }),
    http.get(workOrders, ({ request }) =>
      list(new URL(request.url).searchParams),
    ),
  );

  await open("/admin", admin);
  await screen.findByRole("button", { name: "Today 1" });
  await screen.findByRole("button", { name: "This year 3" });
  fireEvent.click(await screen.findByRole("button", { name: "This month 2" }));
  const chartLink = await screen.findByRole("link", { name: "Electrical (2)" });
  chartLink.focus();
  expect(document.activeElement).toBe(chartLink);
  expect(
    screen
      .getByRole("link", { name: "Urgent work orders (1)" })
      .getAttribute("href"),
  ).toContain("attention=urgent");
  expect(
    screen
      .getByRole("link", { name: "Overdue work orders (1)" })
      .getAttribute("href"),
  ).toContain("attention=overdue");
  fireEvent.click(chartLink);
  await screen.findByRole("heading", { name: "Work orders" });
  await screen.findByText(fixture.title);
  expect(location.pathname).toBe("/work-orders");
  const expected = {
    mode: "managed",
    month: dates.month,
    category: category.code,
  };
  expect(
    Object.fromEntries(new URLSearchParams(location.search)),
  ).toMatchObject(expected);
  expect(Object.fromEntries(list.mock.lastCall![0])).toMatchObject(expected);
});

it("assigns from the managed dispatch queue and refreshes technician workloads", async () => {
  const dispatcher = person("Dispatcher", "dispatcher");
  const first = person("Arta Xhafa", "our_technician");
  const second = person("Beni Deda", "our_technician");
  const occupied = order("WO-2026-00004", "Replace switch", {
    assigneeId: first.userId,
    status: "assigned",
  });
  let pending = order("WO-2026-00005", "Repair corridor lights", {
    priority: "urgent",
  });
  const assignment = vi.fn(async (request: Request) => {
    expect(await request.json()).toEqual({ assigneeId: second.userId });
    pending = { ...pending, status: "assigned", assigneeId: second.userId };
    return HttpResponse.json(pending);
  });
  const restricted = vi.fn(() => new HttpResponse(null, { status: 403 }));
  server.use(
    http.get(maintenance + "/dashboard/summary", restricted),
    http.get(workOrders, ({ request }) => {
      const filters = new URL(request.url).searchParams;
      expect(filters.get("mode")).toBe("managed");
      return page(
        [occupied, pending].filter(
          ({ status }) =>
            !filters.has("status") || status === filters.get("status"),
        ),
        filters,
      );
    }),
    http.get(workOrders + "/" + pending.id + "/suggested-technicians", () =>
      HttpResponse.json([{ userId: second.userId, openJobs: 0 }]),
    ),
    http.patch(workOrders + "/" + pending.id + "/assignment", ({ request }) =>
      assignment(request),
    ),
  );

  await open("/dispatch", dispatcher, [first, second]);
  const queue = within(
    await screen.findByRole("table", { name: "Unassigned queue" }),
  );
  const workloads = within(
    screen.getByRole("table", { name: "Technician workload" }),
  );
  await workloads.findByRole("row", { name: first.fullName + " 1" });
  await workloads.findByRole("row", { name: second.fullName + " 0" });
  expect(queue.queryByText(occupied.title)).toBeNull();
  fireEvent.click(
    await queue.findByRole("button", { name: "Assign " + pending.number }),
  );
  await screen.findByRole("option", { name: "Beni Deda (0 open jobs)" });
  const dialog = within(
    screen.getByRole("dialog", { name: "Assign a technician" }),
  );
  fireEvent.change(dialog.getByLabelText("Technician"), {
    target: { value: second.userId },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Assign" }));
  await queue.findByText("No work is waiting for assignment.");
  await workloads.findByRole("row", { name: second.fullName + " 1" });
  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "Assign a technician" }),
    ).toBeNull(),
  );
  expect(assignment).toHaveBeenCalledOnce();
  expect(restricted).not.toHaveBeenCalled();
});
