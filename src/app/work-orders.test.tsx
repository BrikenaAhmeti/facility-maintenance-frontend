import {
  cleanup,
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
import type {
  Estimate,
  EstimateCost,
} from "@/features/work-orders/estimate-model";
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
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const clickAction = async (name: string) => {
  const button = await screen.findByRole<HTMLButtonElement>("button", { name });
  await waitFor(() => expect(button.disabled).toBe(false));
  fireEvent.click(button);
};

it("downloads the CSV for every page of the visible work order filters", async () => {
  const user = person("Dispatcher", "dispatcher");
  const matches = Array.from({ length: 12 }, (_, index) =>
    makeOrder({
      number: "WO-2026-" + String(index + 1).padStart(5, "0"),
      title: "Repair " + (index + 1),
      category: "electrical",
      reporterId: user.userId,
      status: "assigned",
    }),
  );
  const rows = [
    ...matches,
    makeOrder({
      number: "WO-2026-00013",
      title: "Already finished",
      reporterId: user.userId,
      status: "done",
    }),
    makeOrder({
      number: "WO-2026-00014",
      title: "Due next month",
      reporterId: user.userId,
      dueAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    }),
  ];
  const rawRow = ({
    number,
    title,
    status,
    priority,
    dueAt,
  }: WorkOrderDetail) =>
    [number, title, status, priority, dueAt, 'Updated "visit"\nCall received']
      .map((value) => '"' + value.replaceAll('"', '""') + '"')
      .join(",") + "\r\n";
  const header = '"number","title","status","priority","dueAt","timeline"\r\n';
  const exported = vi.fn(({ request }: { request: Request }) => {
    const query = new URL(request.url).searchParams;
    expect(Object.fromEntries(query)).toEqual({
      category: "electrical",
      reporterId: user.userId,
      mode: "managed",
      sortBy: "number",
      sortOrder: "asc",
    });
    expect(request.headers.get("Authorization")).toBe("Bearer test-token");
    return new HttpResponse(header + rows.map(rawRow).join(""), {
      headers: { "Content-Type": "text/csv; charset=utf-8" },
    });
  });
  const objectUrl = vi
    .spyOn(URL, "createObjectURL")
    .mockReturnValue("blob:csv");
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => undefined);
  server.use(
    http.get(workOrders, ({ request }) => {
      const query = new URL(request.url).searchParams;
      expect(query.get("reporterId")).toBe(user.userId);
      expect(query.get("category")).toBe("electrical");
      expect(query.get("pageSize")).toBe("100");
      return HttpResponse.json({
        data: rows,
        meta: { page: 1, pageSize: 100, total: rows.length, totalPages: 1 },
      });
    }),
    http.get(workOrders + "/export.csv", exported),
  );

  await open(
    "/work-orders?view=reports&category=electrical&attention=overdue&page=2&sortBy=number&sortOrder=asc",
    user,
  );
  await screen.findByText("12 matching work orders");
  await screen.findByText("Page 2 of 2");
  expect(screen.getByText("Repair 12")).toBeTruthy();
  expect(screen.queryByText("Already finished")).toBeNull();
  expect(screen.queryByText("Repair 1")).toBeNull();
  await clickAction("Download CSV");
  await waitFor(() => expect(click).toHaveBeenCalledOnce());
  expect(exported).toHaveBeenCalledOnce();
  expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
    "work-orders.csv",
  );
  const file = objectUrl.mock.calls[0]?.[0];
  expect(file).toBeInstanceOf(Blob);
  expect((await (file as Blob).text()).replace(/^\uFEFF/, "")).toBe(
    header + matches.map(rawRow).join(""),
  );
});

it("downloads the PDF of an active ticket in the selected language", async () => {
  const user = person("Reporter", "client_user");
  const order = makeOrder({ reporterId: user.userId, status: "in_progress" });
  const { path } = stubDetail(order);
  const pdf = vi.fn(({ request }: { request: Request }) => {
    expect(request.headers.get("Authorization")).toBe("Bearer test-token");
    expect(request.headers.get("Accept-Language")).toBe("sq");
    return new HttpResponse("%PDF-1.7\n", {
      headers: { "Content-Type": "application/pdf" },
    });
  });
  server.use(http.get(path + "/pdf", pdf));
  const objectUrl = vi
    .spyOn(URL, "createObjectURL")
    .mockReturnValue("blob:pdf");
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => undefined);
  await open("/work-orders/" + order.id, user);
  await screen.findByRole("button", { name: "Download ticket PDF" });
  fireEvent.click(screen.getByRole("button", { name: "SQ (Shqip)" }));
  await clickAction("Shkarko urdhrin në PDF");
  await waitFor(() => expect(click).toHaveBeenCalledOnce());
  expect(pdf).toHaveBeenCalledOnce();
  expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
    order.number + ".pdf",
  );
  expect((objectUrl.mock.calls[0]?.[0] as Blob).type).toBe("application/pdf");
});

it("refreshes a lost offer after a second claimant and opens the job on a successful claim", async () => {
  const user = person("Technician", "our_technician");
  const rival = person("Other technician", "our_technician");
  const contested = {
    id: crypto.randomUUID(),
    number: "WO-2026-00012",
    title: "Check the boiler",
    category: "heating",
    priority: "normal",
  };
  const available = {
    id: crypto.randomUUID(),
    number: "WO-2026-00013",
    title: "Fix the loose handle",
    category: "building",
    priority: "high",
  };
  const claimed = new Map<string, string>();
  const load = vi.fn(() =>
    HttpResponse.json(
      [contested, available].filter(({ id }) => !claimed.has(id)),
    ),
  );
  const claim = vi.fn(
    ({
      request,
      params,
    }: {
      request: Request;
      params: { id?: string | readonly string[] };
    }) => {
      const id = String(params.id);
      if (claimed.has(id)) {
        return HttpResponse.json(
          { code: "WORK_ORDER_OFFER_UNAVAILABLE" },
          { status: 409 },
        );
      }
      const claimant =
        request.headers.get("Authorization") === "Bearer rival-token"
          ? rival
          : user;
      claimed.set(id, claimant.userId);
      return HttpResponse.json({
        id,
        assigneeId: claimant.userId,
        acknowledgedAt: timestamp,
      });
    },
  );
  stubDetail(
    makeOrder({
      id: available.id,
      number: available.number,
      title: available.title,
      assigneeId: user.userId,
      acknowledgedAt: timestamp,
      status: "assigned",
    }),
  );
  server.use(
    http.get(`${workOrders}/offers`, load),
    http.post(`${workOrders}/:id/claim`, claim),
  );

  await open("/tech", user);
  const button = await screen.findByRole("button", {
    name: `Claim ${contested.number}`,
  });
  const winner = await fetch(`${workOrders}/${contested.id}/claim`, {
    method: "POST",
    headers: { Authorization: "Bearer rival-token" },
  });
  expect(winner.status).toBe(200);
  fireEvent.click(button);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "This offer is no longer available.",
  );
  expect(claim).toHaveBeenCalledTimes(2);
  expect(claimed.get(contested.id)).toBe(rival.userId);
  expect(load.mock.calls.length).toBeGreaterThan(1);
  expect(
    screen.queryByRole("button", { name: `Claim ${contested.number}` }),
  ).toBeNull();

  await clickAction(`Claim ${available.number}`);
  await screen.findByRole("heading", { name: available.number });
  expect(claimed.get(available.id)).toBe(user.userId);
  expect(screen.queryByRole("button", { name: "Acknowledge" })).toBeNull();
});

it("retries a reply with the same client message ID after a lost response", async () => {
  const user = person("Reporter", "client_user");
  const order = makeOrder({ reporterId: user.userId });
  const { path } = stubDetail(order);
  type Message = {
    id: string;
    clientMessageId: string;
    workOrderId: string;
    authorId: string;
    createdAt: string;
    text: string;
  };
  const stored = new Map<string, Message>();
  const send = vi.fn(async ({ request }: { request: Request }) => {
    const { clientMessageId, text } = (await request.json()) as Pick<
      Message,
      "clientMessageId" | "text"
    >;
    const previous = stored.get(clientMessageId);
    if (previous) return HttpResponse.json(previous, { status: 201 });
    stored.set(clientMessageId, {
      id: crypto.randomUUID(),
      clientMessageId,
      workOrderId: order.id,
      authorId: user.userId,
      createdAt: timestamp,
      text,
    });
    return HttpResponse.json({ code: "SERVER_ERROR" }, { status: 500 });
  });
  server.use(
    http.get(`${path}/messages`, () =>
      HttpResponse.json({
        data: [...stored.values()],
        meta: {
          page: 1,
          pageSize: 20,
          total: stored.size,
          totalPages: stored.size ? 1 : 0,
        },
      }),
    ),
    http.post(`${path}/messages`, send),
  );

  await open(`/work-orders/${order.id}`, user);
  const reply = await screen.findByLabelText<HTMLTextAreaElement>("Your reply");
  fireEvent.change(reply, {
    target: { value: "<strong>unsafe markup</strong>" },
  });
  await clickAction("Send reply");
  expect(
    screen.getByText("Enter a plain-text reply of up to 2,000 characters."),
  ).toBeTruthy();
  expect(send).not.toHaveBeenCalled();

  fireEvent.change(reply, { target: { value: "I can let you in at noon." } });
  const button = screen.getByRole("button", { name: "Send reply" });
  fireEvent.click(button);
  fireEvent.click(button);
  await screen.findByText("Your reply could not be sent. Try again.");
  expect(send).toHaveBeenCalledOnce();
  expect(reply.value).toBe("I can let you in at noon.");
  await clickAction("Send reply");
  await screen.findByText("I can let you in at noon.");
  expect(reply.value).toBe("");
  expect(screen.getAllByText("I can let you in at noon.")).toHaveLength(1);
  expect(send).toHaveBeenCalledTimes(2);
  expect(stored.size).toBe(1);
});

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

it("records a visit ETA and requires completion notes before finishing work", async () => {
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
  const history = [...order.history];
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
      const body = (await request.json()) as {
        status: WorkOrderDetail["status"];
      };
      const { status } = body;
      statuses.push(status);
      if (status === "en_route") {
        expect(body).toEqual({
          status,
          etaMinMinutes: 60,
          etaMaxMinutes: 180,
          note: "Bringing a new socket",
        });
        history.push({
          id: crypto.randomUUID(),
          action: "status_changed",
          toStatus: status,
          actorId: user.userId,
          assigneeId: user.userId,
          reason: null,
          occurredAt: timestamp,
          etaMinMinutes: 60,
          etaMaxMinutes: 180,
          note: "Bringing a new socket",
        });
      }
      if (status === "done") {
        expect(body).toEqual({
          status,
          workSummary: "Socket replaced and tested.",
        });
        history.push({
          id: crypto.randomUUID(),
          action: "status_changed",
          toStatus: status,
          actorId: user.userId,
          assigneeId: user.userId,
          reason: null,
          occurredAt: timestamp,
          workSummary: "Socket replaced and tested.",
        });
      }
      return save({ status, history });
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
  await clickAction("On the way");
  const visit = within(
    await screen.findByRole("dialog", { name: "On the way" }),
  );
  fireEvent.change(visit.getByLabelText("Earliest arrival (minutes)"), {
    target: { value: "60" },
  });
  fireEvent.change(visit.getByLabelText("Latest arrival (minutes)"), {
    target: { value: "30" },
  });
  fireEvent.change(visit.getByLabelText("Visit note"), {
    target: { value: "Bringing a new socket" },
  });
  fireEvent.click(visit.getByRole("button", { name: "On the way" }));
  expect(
    visit.getByText("Latest arrival must be at or after earliest arrival."),
  ).toBeTruthy();
  expect(statuses).toEqual([]);
  fireEvent.change(visit.getByLabelText("Latest arrival (minutes)"), {
    target: { value: "180" },
  });
  fireEvent.click(visit.getByRole("button", { name: "On the way" }));
  await screen.findByText("Estimated arrival in 60–180 min");
  const ticketHeader = screen
    .getByRole("heading", { name: order.number })
    .closest("header");
  expect(ticketHeader?.textContent).toContain("Estimated arrival");
  expect(screen.getByText("Bringing a new socket")).toBeTruthy();
  await clickAction("Start work");
  await screen.findByRole("button", { name: "Mark as done" });
  await clickAction("Pause for parts");
  await screen.findByRole("button", { name: "Mark as done" });
  await clickAction("Resume work");
  await clickAction("Mark as done");
  const completion = within(
    await screen.findByRole("dialog", { name: "Mark as done" }),
  );
  fireEvent.click(completion.getByRole("button", { name: "Mark as done" }));
  expect(
    completion.getByText("Enter completion notes of up to 5,000 characters."),
  ).toBeTruthy();
  expect(statuses).not.toContain("done");
  fireEvent.change(completion.getByLabelText("Completion notes"), {
    target: { value: "Socket replaced and tested." },
  });
  fireEvent.click(completion.getByRole("button", { name: "Mark as done" }));
  await screen.findByText("Done");
  expect(screen.getByText("Socket replaced and tested.")).toBeTruthy();
  expect(statuses).toEqual([
    "en_route",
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
  const activity = screen.getByText("Technician assigned").closest("ol");
  expect(activity?.firstElementChild?.textContent).toContain(
    "Technician assigned",
  );
  expect(activity?.lastElementChild?.textContent).toContain(
    "Replaced the socket",
  );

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

it("keeps included time separate and refuses only the revision the client admin reviewed", async () => {
  const technician = person("Technician", "our_technician");
  const owner = person("Client administrator", "client_admin");
  const order = makeOrder({
    status: "assigned",
    assigneeId: technician.userId,
    acknowledgedAt: timestamp,
  });
  const { path } = stubDetail(order);
  const estimatePath = `${path}/estimate`;
  const cost: EstimateCost = {
    minutes: 90,
    includedMinutes: 60,
    excessMinutes: 30,
    parts: [{ name: "Fuse", quantity: 2, unitPriceCents: 450 }],
    partsCents: 900,
    laborCents: 1500,
    additionalVisitCents: 1500,
    totalCents: 3900,
    currency: "EUR",
  };
  let presented: Estimate | null = null;
  const propose = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({ minutes: 90, parts: cost.parts });
    presented = { revision: 1, state: "pending", quote: cost, reason: null };
    return HttpResponse.json(presented, { status: 201 });
  });
  const decide = vi.fn(async ({ request }: { request: Request }) => {
    const body = await request.json();
    if (decide.mock.calls.length === 1) {
      expect(body).toEqual({ revision: 1, decision: "approve" });
      if (!presented) throw new Error("Missing estimate");
      presented = { ...presented, revision: 2 };
      return HttpResponse.json(
        { code: "WORK_ORDER_ESTIMATE_CHANGED" },
        { status: 409 },
      );
    }
    expect(body).toEqual({
      revision: 2,
      decision: "reject",
      reason: "Please check the extra visit.",
    });
    presented = {
      revision: 2,
      state: "rejected",
      quote: cost,
      reason: "Please check the extra visit.",
    };
    return HttpResponse.json(presented);
  });
  server.use(
    http.get(estimatePath, () =>
      HttpResponse.json({
        visit: { included: false, state: "reserved" },
        estimate: presented,
        charges: null,
      }),
    ),
    http.post(estimatePath, propose),
    http.post(`${estimatePath}/decision`, decide),
    http.get(
      `${path}/suggested-technicians`,
      () => new HttpResponse(null, { status: 403 }),
    ),
  );

  const url = `/work-orders/${order.id}`;
  await open(url, technician);
  await clickAction("Submit an estimate");
  const proposal = within(
    await screen.findByRole("dialog", { name: "Submit an estimate" }),
  );
  fireEvent.change(proposal.getByLabelText("Total minutes"), {
    target: { value: "90" },
  });
  fireEvent.click(proposal.getByRole("button", { name: "Add part" }));
  for (const [label, value] of [
    ["Part", "Fuse"],
    ["Quantity", "2"],
    ["Unit price in EUR", "4,50"],
  ]) {
    fireEvent.change(proposal.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(proposal.getByRole("button", { name: "Submit estimate" }));
  const estimate = within(screen.getByRole("region", { name: "Estimate" }));
  await estimate.findByRole("heading", { name: "Revision 1" });
  expect(
    estimate.getByText("Included minutes").nextElementSibling?.textContent,
  ).toBe("60");
  expect(
    estimate.getByText("Extra minutes").nextElementSibling?.textContent,
  ).toBe("30");
  expect(
    estimate.getByText("Total extras").nextElementSibling?.textContent,
  ).toBe("€39.00");
  expect(propose).toHaveBeenCalledOnce();
  expect(
    estimate.queryByRole("button", { name: "Approve estimate" }),
  ).toBeNull();

  cleanup();
  await open(url, owner);
  await clickAction("Approve estimate");
  const approval = within(
    await screen.findByRole("dialog", { name: "Approve revision 1" }),
  );
  fireEvent.click(approval.getByRole("button", { name: "Confirm approval" }));
  const refreshed = within(screen.getByRole("region", { name: "Estimate" }));
  await refreshed.findByRole("heading", { name: "Revision 2" });
  await refreshed.findByText(
    "The estimate changed. Review the latest revision before deciding.",
  );
  expect(decide).toHaveBeenCalledOnce();

  await clickAction("Refuse estimate");
  const refusal = within(
    await screen.findByRole("dialog", { name: "Refuse revision 2" }),
  );
  fireEvent.change(refusal.getByLabelText("Refusal reason (optional)"), {
    target: { value: "Please check the extra visit." },
  });
  fireEvent.click(refusal.getByRole("button", { name: "Confirm refusal" }));
  await refreshed.findByText("Refused");
  expect(
    refreshed.getByText("Reason for refusal: Please check the extra visit."),
  ).toBeTruthy();
  expect(decide).toHaveBeenCalledTimes(2);
  expect(
    refreshed.queryByRole("button", { name: "Approve estimate" }),
  ).toBeNull();
});
