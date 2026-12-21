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
import type { ActivityRecord } from "@/features/activity/activity-model";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import type {
  PreventiveVisit,
  PreventiveVisitChange,
} from "@/features/scheduling/preventive-model";
import { server } from "@/test/setup";

const endpoint = (path: string) => new URL(path, location.origin).href;
const auditEndpoint = endpoint("/api/notifications/audit-logs");
const visitsEndpoint = endpoint("/api/maintenance/schedules/preventive");
const clientId = crypto.randomUUID();
const foreignClientId = crypto.randomUUID();
const owner: CurrentUser = {
  userId: crypto.randomUUID(),
  orgId: clientId,
  fullName: "Client administrator",
  email: "owner@example.test",
  phone: null,
  role: "client_admin",
  mode: "managed",
  language: "en",
  skills: [],
  unitIds: [],
  active: true,
};
const platform: CurrentUser = {
  ...owner,
  userId: crypto.randomUUID(),
  orgId: null,
  mode: null,
  role: "platform_admin",
  fullName: "Platform administrator",
};

const page = (
  data: unknown[],
  current = 1,
  pageSize = 10,
  total = data.length,
) =>
  HttpResponse.json({
    data,
    meta: {
      page: current,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  });

const open = async (path: string, user: CurrentUser) => {
  for (const service of [
    "IDENTITY",
    "PROPERTY",
    "MAINTENANCE",
    "NOTIFICATIONS",
  ])
    vi.stubEnv(`VITE_${service}_URL`, "");
  vi.resetModules();
  history.replaceState(null, "", path);
  const { default: App } = await import("@/app/app");
  const { i18n } = await import("@/lib/i18n");
  await i18n.changeLanguage("en");
  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), () =>
      HttpResponse.json({ accessToken: "test-token" }),
    ),
    http.get(endpoint("/api/v1/users/me"), () => HttpResponse.json(user)),
    http.get(endpoint("/api/v1/clients"), () => page([])),
    http.get(endpoint("/api/v1/registration-requests"), () => page([])),
  );
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
};

afterEach(() => {
  vi.unstubAllEnvs();
});

it("blocks a cross-client activity link and hides audit data when the server rejects access", async () => {
  const readAudit = vi.fn(({ request }: { request: Request }) => {
    const query = new URL(request.url).searchParams;
    expect(query.get("clientId")).toBe(clientId);
    return HttpResponse.json(
      { message: "Audit log access is unavailable" },
      { status: 403 },
    );
  });
  server.use(http.get(auditEndpoint, readAudit));

  await open("/client/activity?clientId=" + foreignClientId, owner);
  expect((await screen.findByRole("alert")).textContent).toBe(
    "You can only view your own client's activity.",
  );
  expect(readAudit).not.toHaveBeenCalled();
  expect(screen.queryByRole("table", { name: "Activity" })).toBeNull();
  expect(screen.queryByLabelText("Client ID")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Go to my client's activity" }),
  );
  await screen.findByText("You do not have access to this activity.");
  expect(readAudit).toHaveBeenCalledOnce();
  expect(screen.queryByRole("table", { name: "Activity" })).toBeNull();
  expect(location.search).not.toContain(foreignClientId);
});

it("preserves platform activity filters in the URL and finds matches on a later API page", async () => {
  const entityId = crypto.randomUUID();
  const entry = (overrides: Partial<ActivityRecord> = {}): ActivityRecord => ({
    eventId: crypto.randomUUID(),
    actor: "system",
    clientId,
    action: "work_order.pdf_download",
    target: { type: "work_order", id: entityId },
    outcome: "succeeded",
    correlationId: "download-request",
    occurredAt: "2026-05-31T22:30:00.000Z",
    changedFields: [],
    ...overrides,
  });
  const match = entry({ changedFields: ["status"] });
  const history = [
    ...Array.from({ length: 96 }, () =>
      entry({ occurredAt: "2026-06-01T22:30:00.000Z" }),
    ),
    entry({ action: "notification.inbox_delivery" }),
    entry({ actor: owner.userId }),
    entry({ target: { type: "work_order", id: crypto.randomUUID() } }),
    entry({ outcome: "denied" }),
    match,
  ];
  const readAudit = vi.fn(({ request }: { request: Request }) => {
    const query = new URL(request.url).searchParams;
    const current = Number(query.get("page"));
    const pageSize = Number(query.get("pageSize"));
    if (pageSize === 100) {
      expect([...query.keys()].sort()).toEqual([
        "clientId",
        "page",
        "pageSize",
      ]);
      expect(query.get("clientId")).toBe(clientId);
    }
    const offset = (current - 1) * pageSize;
    return page(
      history.slice(offset, offset + pageSize),
      current,
      pageSize,
      history.length,
    );
  });
  server.use(http.get(auditEndpoint, readAudit));

  await open("/admin/activity", platform);
  const filter = within(
    await screen.findByRole("form", { name: "Activity filters" }),
  );
  const filters = [
    ["From date", "2026-06-01"],
    ["To date", "2026-06-01"],
    ["Action", "work_order.pdf_download"],
    ["Actor", "system"],
    ["Entity type or ID", entityId],
    ["Outcome", "succeeded"],
    ["Client ID", clientId],
  ];
  for (const [label, value] of filters)
    fireEvent.change(filter.getByLabelText(label), { target: { value } });
  fireEvent.click(filter.getByRole("button", { name: "Apply filters" }));
  const table = within(await screen.findByRole("table", { name: "Activity" }));
  await table.findByText("status");
  expect(table.getAllByRole("row")).toHaveLength(2);
  expect(table.getByText("Ticket PDF downloaded")).toBeTruthy();
  const search = new URLSearchParams(location.search);
  expect(Object.fromEntries(search)).toEqual({
    from: "2026-06-01",
    to: "2026-06-01",
    action: "work_order.pdf_download",
    actor: "system",
    entity: entityId,
    outcome: "succeeded",
    clientId,
  });
  const requests = readAudit.mock.calls.map(
    ([{ request }]) => new URL(request.url).searchParams,
  );
  expect(
    requests.some(
      (params) =>
        params.get("page") === "2" && params.get("pageSize") === "100",
    ),
  ).toBe(true);
});

it("schedules a covered item, changes the visit to a place, and pauses it", async () => {
  const nodeId = "11".repeat(12);
  const itemId = "22".repeat(12);
  const visitId = crypto.randomUUID();
  const localTime = "2031-04-15T09:30";
  const firstReport = {
    itemId,
    title: "Inspect circuit breaker",
    description: "Check the terminals",
    priority: "normal" as const,
  };
  const changedReport = {
    title: "Inspect workshop",
    description: firstReport.description,
    priority: "normal" as const,
    nodeId,
    category: "electrical",
  };
  let saved: PreventiveVisit | undefined;
  const create = vi.fn(async ({ request }: { request: Request }) => {
    const input = (await request.json()) as Extract<
      PreventiveVisitChange,
      { type: "create" }
    >["body"];
    expect(input).toEqual({
      ...firstReport,
      intervalDays: 30,
      nextRunAt: new Date(localTime).toISOString(),
    });
    const { intervalDays, nextRunAt, ...report } = input;
    saved = {
      id: visitId,
      clientId,
      report,
      intervalDays,
      nextRunAt,
      paused: false,
    };
    return HttpResponse.json(saved, { status: 201 });
  });
  const update = vi.fn(async ({ request }: { request: Request }) => {
    const input = (await request.json()) as Extract<
      PreventiveVisitChange,
      { type: "update" }
    >["body"];
    expect(saved).toBeDefined();
    if (!saved) throw new Error("Missing visit");
    expect(input).toEqual(
      update.mock.calls.length === 1
        ? { report: changedReport, intervalDays: 60 }
        : { paused: true },
    );
    saved = { ...saved, ...input };
    return HttpResponse.json(saved);
  });
  const place = {
    id: nodeId,
    parentId: null,
    type: "location",
    name: "Workshop",
    address: null,
    isUnit: false,
    covered: true,
    effectiveCovered: true,
    children: [],
  };
  server.use(
    http.get(visitsEndpoint, ({ request }) => {
      expect(new URL(request.url).searchParams.get("clientId")).toBe(clientId);
      return HttpResponse.json(saved ? [saved] : []);
    }),
    http.post(visitsEndpoint, create),
    http.patch(visitsEndpoint + "/" + visitId, update),
    http.get(endpoint("/api/property/nodes"), ({ request }) => {
      expect(new URL(request.url).searchParams.get("clientId")).toBe(clientId);
      return HttpResponse.json([
        place,
        {
          ...place,
          id: "33".repeat(12),
          name: "Uncovered workshop",
          effectiveCovered: false,
        },
      ]);
    }),
    http.get(endpoint(`/api/property/nodes/${nodeId}/items`), () =>
      HttpResponse.json([{ id: itemId, name: "Circuit breaker" }]),
    ),
    http.get(endpoint("/api/property/catalog/categories"), () =>
      HttpResponse.json([
        { code: "electrical", name: { en: "Electrical", sq: "Elektrike" } },
      ]),
    ),
  );

  await open("/schedules", owner);
  fireEvent.click(
    await screen.findByRole("button", { name: "Schedule a visit" }),
  );
  const editor = within(
    await screen.findByRole("dialog", { name: "Schedule a visit" }),
  );
  await editor.findByRole("option", { name: "Workshop" });
  expect(
    editor.queryByRole("option", { name: "Uncovered workshop" }),
  ).toBeNull();
  fireEvent.change(editor.getByLabelText("Covered place"), {
    target: { value: nodeId },
  });
  fireEvent.change(editor.getByLabelText("Service target"), {
    target: { value: "item" },
  });
  await editor.findByRole("option", { name: "Circuit breaker" });
  for (const [label, value] of [
    ["Item", itemId],
    ["Title", firstReport.title],
    ["Description", firstReport.description],
    ["Next visit (local time)", localTime],
  ])
    fireEvent.change(editor.getByLabelText(label), { target: { value } });
  fireEvent.click(editor.getByRole("button", { name: "Save visit" }));
  await screen.findByText(firstReport.title);
  expect(create).toHaveBeenCalledOnce();

  fireEvent.click(
    screen.getByRole("button", { name: "Edit preventive visit" }),
  );
  const edit = within(
    await screen.findByRole("dialog", { name: "Edit preventive visit" }),
  );
  fireEvent.click(edit.getByRole("button", { name: "Change target" }));
  fireEvent.change(await edit.findByLabelText("Covered place"), {
    target: { value: nodeId },
  });
  fireEvent.change(edit.getByLabelText("Service target"), {
    target: { value: "place" },
  });
  for (const [label, value] of [
    ["Category", "electrical"],
    ["Title", changedReport.title],
    ["Interval in days", "60"],
  ])
    fireEvent.change(await edit.findByLabelText(label), { target: { value } });
  fireEvent.click(edit.getByRole("button", { name: "Save visit" }));
  await screen.findByText(changedReport.title);
  expect(screen.getByText("Every 60 days")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Pause visit" }));
  await screen.findByRole("button", { name: "Resume visit" });
  const table = within(
    screen.getByRole("table", { name: "Preventive visits" }),
  );
  expect(table.getByText("Paused")).toBeTruthy();
  expect(update).toHaveBeenCalledTimes(2);
  const filter = within(screen.getByRole("form", { name: "Visit filters" }));
  fireEvent.change(filter.getByLabelText("Status"), {
    target: { value: "paused" },
  });
  fireEvent.click(filter.getByRole("button", { name: "Apply filters" }));
  await waitFor(() =>
    expect(new URLSearchParams(location.search).get("state")).toBe("paused"),
  );
  expect(table.getByText(changedReport.title)).toBeTruthy();
});
