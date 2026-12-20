import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { StrictMode, type PropsWithChildren } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import type { Person } from "@/features/people/people-model";
import type { WorkOrderDetail } from "@/features/work-orders/work-order-model";
import { server } from "@/test/setup";

vi.mock("@/app/query-provider", async () => {
  const { QueryClient, QueryClientProvider } =
    await import("@tanstack/react-query");
  const { useState } = await import("react");
  return {
    QueryProvider: ({ children }: PropsWithChildren) => {
      const [client] = useState(
        () =>
          new QueryClient({ defaultOptions: { queries: { retry: false } } }),
      );
      return (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );
    },
  };
});

const endpoint = (path: string) => new URL(path, location.origin).href;
const workOrders = endpoint("/api/maintenance/work-orders");
const timestamp = "2026-01-01T00:00:00.000Z";
const clientId = crypto.randomUUID();
let resetSession: (() => void) | undefined;

const person = (fullName: string, role: CurrentUser["role"]): Person => ({
  userId: crypto.randomUUID(),
  orgId: role.startsWith("client_") ? clientId : null,
  fullName,
  email: "user@example.test",
  phone: null,
  skills: [],
  cityCodes: [],
  allSkills: false,
  manageMaintenance: false,
  unitIds: [],
  role,
  active: true,
  language: "en",
  status: "active",
  createdAt: timestamp,
});

const makeOrder = (fields: Partial<WorkOrderDetail> = {}): WorkOrderDetail => ({
  id: crypto.randomUUID(),
  number: "WO-2026-00042",
  title: "Replace failed socket",
  description: "The socket beside the entrance has no power.",
  priority: "urgent",
  status: "reported",
  locationPath: [{ name: "Workshop" }, { name: "Entrance" }],
  clientId,
  reporterId: crypto.randomUUID(),
  assigneeId: null,
  team: "platform",
  dueAt: timestamp,
  acknowledgedAt: null,
  history: [],
  parts: [],
  logs: [],
  attachments: [],
  ...fields,
});

const stubDetail = (initial: WorkOrderDetail) => {
  let order = initial;
  const path = `${workOrders}/${order.id}`;
  server.use(http.get(path, () => HttpResponse.json(order)));
  return {
    path,
    save: (fields: Partial<WorkOrderDetail>) => {
      order = { ...order, ...fields };
      return HttpResponse.json(order);
    },
  };
};

const open = async (path: string, user: Person, technicians: Person[] = []) => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_MAINTENANCE_URL", "");
  vi.stubEnv("VITE_PROPERTY_URL", "");
  vi.resetModules();
  window.history.replaceState(null, "", path);
  const { default: App } = await import("@/app/app");
  const { setAccessToken } = await import("@/lib/api-client");
  const { i18n } = await import("@/lib/i18n");
  await i18n.changeLanguage("en");
  resetSession = () => setAccessToken(null);
  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), () =>
      HttpResponse.json({ accessToken: "test-token" }),
    ),
    http.get(endpoint("/api/v1/users/me"), () => HttpResponse.json(user)),
    http.get(workOrders + "/dispatch-notices", () => HttpResponse.json([])),
    http.get(endpoint("/api/v1/users"), () =>
      HttpResponse.json({
        data: technicians,
        meta: {
          page: 1,
          pageSize: 100,
          total: technicians.length,
          totalPages: 1,
        },
      }),
    ),
    http.get(endpoint("/api/property/catalog/categories"), () =>
      HttpResponse.json([
        { code: "electrical", name: { en: "Electrical", sq: "Elektrike" } },
      ]),
    ),
  );
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
};

afterEach(() => {
  resetSession?.();
  vi.unstubAllEnvs();
});

const clickAction = async (name: string) => {
  const button = await screen.findByRole<HTMLButtonElement>("button", { name });
  await waitFor(() => expect(button.disabled).toBe(false));
  fireEvent.click(button);
};

it("keeps filters, sorting and pagination in the URL and restores them from a work order", async () => {
  const user = person("Dispatcher", "dispatcher");
  const order = makeOrder();
  const { path } = stubDetail(order);
  const list = vi.fn(({ request }: { request: Request }) => {
    const query = new URL(request.url).searchParams;
    return HttpResponse.json({
      data: [order],
      meta: {
        page: Number(query.get("page")),
        pageSize: 10,
        total: 25,
        totalPages: 3,
      },
    });
  });
  server.use(
    http.get(workOrders, list),
    http.get(`${path}/suggested-technicians`, () =>
      HttpResponse.json({ code: "FORBIDDEN" }, { status: 403 }),
    ),
  );

  await open("/work-orders?status=reported&search=socket&page=2", user);
  await screen.findByRole("link", { name: order.number });
  const queries = () =>
    list.mock.calls.map(([{ request }]) =>
      Object.fromEntries(new URL(request.url).searchParams),
    );
  expect(queries()).toContainEqual(
    expect.objectContaining({
      status: "reported",
      search: "socket",
      page: "2",
      sortBy: "assignment",
      sortOrder: "asc",
    }),
  );
  expect(screen.getByText("Overdue").parentElement?.className).toContain(
    "text-red",
  );
  expect(screen.getByText("Workshop / Entrance")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Priority"), {
    target: { value: "urgent" },
  });
  fireEvent.click(screen.getByText("More filters"));
  fireEvent.change(screen.getByLabelText("Category"), {
    target: { value: "electrical" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
  await waitFor(() =>
    expect(queries()).toContainEqual(
      expect.objectContaining({
        priority: "urgent",
        category: "electrical",
        page: "1",
      }),
    ),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Due" }));
  await waitFor(() =>
    expect(queries()).toContainEqual(
      expect.objectContaining({ sortBy: "dueAt", sortOrder: "asc", page: "1" }),
    ),
  );
  await screen.findByRole("link", { name: order.number });
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await waitFor(() =>
    expect(queries()).toContainEqual(
      expect.objectContaining({ sortBy: "dueAt", page: "2" }),
    ),
  );
  const search = location.search;

  fireEvent.click(await screen.findByRole("link", { name: order.number }));
  await screen.findByRole("heading", { name: order.number });
  fireEvent.click(screen.getByRole("link", { name: "Back to work orders" }));
  await screen.findByRole("heading", { name: "Work orders" });
  expect(location.search).toBe(search);
});

it("assigns a suggested technician and requires a cancellation reason", async () => {
  const user = person("Dispatcher", "dispatcher");
  const technician = {
    ...person("Mira Hoxha", "our_technician"),
    skills: ["electrical"],
  };
  const wrongSkill = {
    ...person("Arben Dema", "our_technician"),
    skills: ["plumbing"],
  };
  const order = makeOrder();
  const { path, save } = stubDetail(order);
  const assignment = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({ assigneeId: technician.userId });
    return save({ status: "assigned", assigneeId: technician.userId });
  });
  const cancel = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({ reason: "Duplicate report" });
    return save({ status: "cancelled" });
  });
  server.use(
    http.get(`${path}/suggested-technicians`, () =>
      HttpResponse.json([{ userId: technician.userId, openJobs: 1 }]),
    ),
    http.patch(`${path}/assignment`, assignment),
    http.post(`${path}/cancel`, cancel),
  );

  await open(`/work-orders/${order.id}`, user, [technician, wrongSkill]);
  await clickAction("Assign");
  const assign = within(
    await screen.findByRole("dialog", { name: "Assign a technician" }),
  );
  await assign.findByRole("option", { name: "Mira Hoxha (1 open job)" });
  expect(
    assign.queryByRole("option", { name: wrongSkill.fullName }),
  ).toBeNull();
  fireEvent.change(assign.getByLabelText("Technician"), {
    target: { value: technician.userId },
  });
  fireEvent.click(assign.getByRole("button", { name: "Assign" }));
  await screen.findByText("Assigned");
  expect(assignment).toHaveBeenCalledOnce();

  await clickAction("Cancel work order");
  const cancellation = within(
    await screen.findByRole("dialog", { name: "Cancel work order" }),
  );
  fireEvent.click(
    cancellation.getByRole("button", { name: "Cancel work order" }),
  );
  expect(
    cancellation.getByText(
      "Enter a cancellation reason of up to 1,000 characters.",
    ),
  ).toBeTruthy();
  expect(cancel).not.toHaveBeenCalled();
  fireEvent.change(cancellation.getByLabelText("Cancellation reason"), {
    target: { value: " Duplicate report " },
  });
  fireEvent.click(
    cancellation.getByRole("button", { name: "Cancel work order" }),
  );
  await screen.findByText("Cancelled");
  expect(cancel).toHaveBeenCalledOnce();
  expect(screen.queryByRole("button", { name: "Assign" })).toBeNull();
});

it("lets a technician pause, resume and finish, then refreshes the details after entries", async () => {
  const user = person("Technician", "our_technician");
  const order = makeOrder({
    status: "assigned",
    assigneeId: user.userId,
    history: [
      {
        id: crypto.randomUUID(),
        action: "assigned",
        toStatus: "assigned",
        actorId: user.userId,
        assigneeId: user.userId,
        reason: null,
        occurredAt: timestamp,
      },
    ],
  });
  const { path, save } = stubDetail(order);
  const statuses: WorkOrderDetail["status"][] = [];
  const downloadUrl = "http://127.0.0.1:9000/repaired.png?X-Amz-Signature=test";
  server.use(
    http.get(workOrders, ({ request }) => {
      const query = new URL(request.url).searchParams;
      expect(query.get("assigneeId")).toBe(user.userId);
      return HttpResponse.json({
        data: [order],
        meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
      });
    }),
    http.post(`${path}/acknowledge`, () => save({ acknowledgedAt: timestamp })),
    http.patch(`${path}/status`, async ({ request }) => {
      const { status } = (await request.json()) as {
        status: WorkOrderDetail["status"];
      };
      statuses.push(status);
      return save({ status });
    }),
    http.post(`${path}/logs`, async ({ request }) => {
      expect(await request.json()).toEqual({
        minutes: 30,
        note: "Replaced the socket",
      });
      return save({
        logs: [
          {
            id: crypto.randomUUID(),
            authorId: user.userId,
            minutes: 30,
            note: "Replaced the socket",
            createdAt: "2026-01-02T00:00:00.000Z",
          },
        ],
      });
    }),
    http.post(`${path}/parts`, async ({ request }) => {
      expect(await request.json()).toEqual({
        name: "Socket",
        quantity: 2,
        unitPrice: 12.5,
      });
      return save({
        parts: [
          {
            id: crypto.randomUUID(),
            name: "Socket",
            quantity: 2,
            unitPrice: 12.5,
            createdAt: timestamp,
          },
        ],
      });
    }),
    http.post(`${path}/attachments`, async ({ request }) => {
      const form = await request.formData();
      expect(form.get("kind")).toBe("after");
      expect(form.get("file")).toMatchObject({ name: "repaired.png" });
      return save({
        attachments: [
          {
            id: crypto.randomUUID(),
            kind: "after",
            createdAt: timestamp,
            downloadUrl,
          },
        ],
      });
    }),
  );

  await open("/work-orders", user, [user]);
  fireEvent.click(await screen.findByRole("link", { name: order.number }));
  await screen.findByText("Technician assigned");
  expect(screen.queryByRole("button", { name: "Confirm work" })).toBeNull();
  await clickAction("Acknowledge");
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Acknowledge" })).toBeNull(),
  );
  await clickAction("Start work");
  await screen.findByRole("button", { name: "Mark as done" });
  await clickAction("Pause for parts");
  await screen.findByRole("button", { name: "Mark as done" });
  await clickAction("Resume work");
  await clickAction("Mark as done");
  await screen.findByText("Done");
  expect(statuses).toEqual([
    "in_progress",
    "waiting_parts",
    "in_progress",
    "done",
  ]);

  await clickAction("Log time");
  const log = within(await screen.findByRole("dialog", { name: "Log time" }));
  fireEvent.change(log.getByLabelText("Minutes"), { target: { value: "30" } });
  fireEvent.change(log.getByLabelText("Note"), {
    target: { value: "Replaced the socket" },
  });
  fireEvent.click(log.getByRole("button", { name: "Log time" }));
  expect(await screen.findByText("30 minutes logged")).toBeTruthy();
  expect(
    screen
      .getAllByRole("listitem")
      .slice(0, 2)
      .map((entry) => entry.textContent),
  ).toEqual([
    expect.stringContaining("Technician assigned"),
    expect.stringContaining("Replaced the socket"),
  ]);

  await clickAction("Add part");
  const part = within(await screen.findByRole("dialog", { name: "Add part" }));
  fireEvent.change(part.getByLabelText("Part"), {
    target: { value: "Socket" },
  });
  fireEvent.change(part.getByLabelText("Quantity"), { target: { value: "2" } });
  fireEvent.change(part.getByLabelText("Unit price"), {
    target: { value: "12,50" },
  });
  fireEvent.click(part.getByRole("button", { name: "Add part" }));
  await within(await screen.findByRole("table", { name: "Parts" })).findByText(
    "12.50",
  );

  await clickAction("Upload photo");
  const photo = within(
    await screen.findByRole("dialog", { name: "Upload photo" }),
  );
  fireEvent.change(photo.getByLabelText("Photo type"), {
    target: { value: "after" },
  });
  fireEvent.change(photo.getByLabelText("Photo"), {
    target: {
      files: [new File(["image"], "repaired.png", { type: "image/png" })],
    },
  });
  fireEvent.click(photo.getByRole("button", { name: "Upload photo" }));
  const preview = await screen.findByRole("img", { name: "After photo 1" });
  expect(preview.getAttribute("src")).toBe(downloadUrl);
  expect(
    screen
      .getByRole("link", { name: "Open After photo 1" })
      .getAttribute("href"),
  ).toBe(downloadUrl);
});

it("lets the reporter confirm a completed report from My reports", async () => {
  const user = person("Resident", "client_user");
  const order = makeOrder({ status: "done", reporterId: user.userId });
  const { path, save } = stubDetail(order);
  const confirm = vi.fn(() => save({ status: "confirmed" }));
  server.use(
    http.get(workOrders, ({ request }) => {
      expect(new URL(request.url).searchParams.get("reporterId")).toBe(
        user.userId,
      );
      return HttpResponse.json({
        data: [order],
        meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
      });
    }),
    http.post(`${path}/confirm`, confirm),
  );

  await open("/work-orders", user);
  fireEvent.click(await screen.findByRole("link", { name: order.number }));
  await clickAction("Confirm work");
  await screen.findByText("Confirmed");
  expect(confirm).toHaveBeenCalledOnce();
  expect(screen.queryByRole("button", { name: "Log time" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Upload photo" })).toBeNull();
});

it("requires a reason when the reporter reopens and shows it in the timeline", async () => {
  const user = person("Resident", "client_user");
  const previousAssigneeId = crypto.randomUUID();
  const order = makeOrder({
    status: "done",
    reporterId: user.userId,
    assigneeId: previousAssigneeId,
    acknowledgedAt: timestamp,
  });
  const { path, save } = stubDetail(order);
  const reason = "The socket failed again";
  const reopen = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({ reason });
    return save({
      status: "reopened",
      assigneeId: null,
      acknowledgedAt: null,
      history: [
        {
          id: crypto.randomUUID(),
          action: "reopened",
          toStatus: "reopened",
          actorId: user.userId,
          assigneeId: previousAssigneeId,
          reason,
          occurredAt: timestamp,
        },
      ],
    });
  });
  server.use(http.post(`${path}/reopen`, reopen));

  await open(`/work-orders/${order.id}`, user);
  await clickAction("Reopen");
  const dialog = within(await screen.findByRole("dialog", { name: "Reopen" }));
  const input = dialog.getByLabelText("Reopening reason");
  const submit = dialog.getByRole("button", { name: "Reopen" });
  fireEvent.change(input, { target: { value: "   " } });
  fireEvent.click(submit);
  expect(
    dialog.getByText("Enter a reopening reason of up to 1,000 characters."),
  ).toBeTruthy();
  expect(reopen).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: ` ${reason} ` } });
  fireEvent.click(submit);

  await screen.findByText("Reopened");
  expect(reopen).toHaveBeenCalledOnce();
  expect(screen.getByText("Unassigned")).toBeTruthy();
  expect(screen.getByText(reason)).toBeTruthy();
  expect(
    screen.getByText(`Previously assigned to ${previousAssigneeId}`),
  ).toBeTruthy();
});

it("refreshes a stale order when reopening returns 409", async () => {
  const user = person("Resident", "client_user");
  const order = makeOrder({ status: "done", reporterId: user.userId });
  const { path, save } = stubDetail(order);
  const reopen = vi.fn(() => {
    save({ status: "confirmed" });
    return HttpResponse.json(
      { code: "WORK_ORDER_INVALID_TRANSITION" },
      { status: 409 },
    );
  });
  server.use(http.post(`${path}/reopen`, reopen));

  await open(`/work-orders/${order.id}`, user);
  await clickAction("Reopen");
  const dialog = within(await screen.findByRole("dialog", { name: "Reopen" }));
  fireEvent.change(dialog.getByLabelText("Reopening reason"), {
    target: { value: "Still broken" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Reopen" }));

  await screen.findByText("Confirmed");
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toBe(
    "The work order has changed. Check its current status and try again.",
  );
  expect(reopen).toHaveBeenCalledOnce();
  expect(screen.queryByRole("dialog", { name: "Reopen" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Reopen" })).toBeNull();
});
