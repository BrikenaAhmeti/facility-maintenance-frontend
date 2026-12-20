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
import App from "@/app/app";
import type { LayoutNode } from "@/features/layout/layout-model";
import { setAccessToken } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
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
const socket = { id: "000000000000000000000003", name: "Socket 1" };
const root: LayoutNode = {
  id: "000000000000000000000001",
  parentId: null,
  type: "location",
  name: "Main site",
  address: null,
  isUnit: false,
  covered: false,
  effectiveCovered: false,
  children: [],
};
const room: LayoutNode = {
  ...root,
  id: "000000000000000000000002",
  parentId: root.id,
  type: "room",
  name: "Workshop",
  covered: true,
  effectiveCovered: true,
};
const stairwell: LayoutNode = {
  ...room,
  id: "000000000000000000000004",
  type: "area",
  name: "Stairwell",
};

const openReport = async (staff = false) => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_PROPERTY_URL", "");
  vi.stubEnv("VITE_MAINTENANCE_URL", "");
  await i18n.changeLanguage("en");
  window.history.replaceState(null, "", "/report");
  const clientId = crypto.randomUUID();
  const layout = vi.fn(({ request }: { request: Request }) => {
    expect(new URL(request.url).searchParams.get("clientId")).toBe(clientId);
    return HttpResponse.json([{ ...root, children: [room, stairwell] }]);
  });
  const items = vi.fn(() => HttpResponse.json([socket]));
  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), () =>
      HttpResponse.json({ accessToken: "test-access-token" }),
    ),
    http.get(endpoint("/api/v1/users/me"), () =>
      HttpResponse.json({
        userId: crypto.randomUUID(),
        orgId: staff ? null : clientId,
        fullName: "Reporter",
        email: "reporter@example.test",
        phone: null,
        skills: [],
        unitIds: [],
        active: true,
        role: staff ? "dispatcher" : "client_user",
        language: "en",
      }),
    ),
    http.get(endpoint("/api/property/nodes"), layout),
    http.get(endpoint(`/api/property/nodes/${room.id}/items`), items),
    http.get(endpoint(`/api/property/nodes/${stairwell.id}/items`), () =>
      HttpResponse.json([]),
    ),
  );
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  const navigation = await screen.findByRole("navigation", {
    name: "Main navigation",
  });
  fireEvent.click(
    within(navigation).getByRole("link", { name: "Report a problem" }),
  );
  await screen.findByRole("heading", { name: "Report a problem" });
  return { clientId, layout, items };
};

const fillReport = async () => {
  fireEvent.click(
    await screen.findByRole("button", { name: "Expand Main site" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Workshop" }));
  fireEvent.click(await screen.findByRole("radio", { name: "Socket 1" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
    target: { value: " Socket has no power " },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Description" }), {
    target: { value: "Outage when using the socket" },
  });
};

afterEach(() => {
  setAccessToken(null);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("picks a covered item, uploads the chosen photos, and opens the created work order", async () => {
  const order = { id: crypto.randomUUID(), number: "WO-2026-00042" };
  const create = vi.fn(async ({ request }: { request: Request }) => {
    expect(request.headers.get("Idempotency-Key")).toBeTruthy();
    expect(await request.json()).toEqual({
      itemId: socket.id,
      title: "Socket has no power",
      description: "Outage when using the socket",
      priority: "urgent",
    });
    return HttpResponse.json(order, { status: 201 });
  });
  const uploads: string[] = [];
  let finishFirstPhoto!: () => void;
  const firstPhoto = new Promise<void>((resolve) => {
    finishFirstPhoto = resolve;
  });
  server.use(
    http.post(workOrders, create),
    http.post(`${workOrders}/${order.id}/attachments`, async ({ request }) => {
      expect(create).toHaveBeenCalledTimes(1);
      const form = await request.formData();
      const file = form.get("file");
      expect(form.get("kind")).toBe("report");
      if (!file || typeof file === "string")
        throw new Error("Expected a photo");
      uploads.push(file.name);
      if (file.name === "first.png") await firstPhoto;
      if (
        file.name === "second.png" &&
        uploads.filter((name) => name === file.name).length === 1
      ) {
        return HttpResponse.json(
          { code: "WORK_ORDER_STORAGE_UNAVAILABLE" },
          { status: 503 },
        );
      }
      return HttpResponse.json({ id: crypto.randomUUID() }, { status: 201 });
    }),
    http.get(`${workOrders}/${order.id}`, () =>
      HttpResponse.json({
        ...order,
        status: "reported",
        priority: "urgent",
        title: "Socket has no power",
        description: "Outage when using the socket",
        clientId: crypto.randomUUID(),
        reporterId: crypto.randomUUID(),
        assigneeId: null,
        team: "platform",
        dueAt: "2026-11-30T11:00:00.000Z",
        acknowledgedAt: null,
        history: [],
        locationPath: [root, room],
      }),
    ),
  );

  const { items } = await openReport();
  fireEvent.click(await screen.findByRole("button", { name: "Main site" }));
  expect(
    screen.getByText("This location is outside maintenance coverage."),
  ).toBeTruthy();
  expect(items).not.toHaveBeenCalled();
  expect(
    screen.queryByRole("button", { name: /add child|rename|delete/i }),
  ).toBeNull();
  await fillReport();
  fireEvent.click(screen.getByRole("radio", { name: "Urgent" }));
  expect(
    screen.getByText("Use urgent for problems that need immediate maintenance.")
      .className,
  ).toContain("text-red");

  const file = (name: string) =>
    new File(["image"], name, { type: "image/png" });
  fireEvent.change(screen.getByLabelText("Add photos"), {
    target: {
      files: Array.from({ length: 6 }, (_, index) =>
        file(`photo-${index}.png`),
      ),
    },
  });
  expect(screen.getByRole("alert").textContent).toBe("Choose up to 5 photos.");
  fireEvent.change(screen.getByLabelText("Add photos"), {
    target: {
      files: [file("first.png"), file("second.png"), file("remove.png")],
    },
  });
  expect(
    screen.getByRole("img", { name: "first.png" }).getAttribute("src"),
  ).toMatch(/^blob:/);
  fireEvent.click(screen.getByRole("button", { name: "Remove remove.png" }));
  expect(screen.queryByRole("img", { name: "remove.png" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Submit report" }));

  try {
    await screen.findByRole("button", { name: "Uploading photos…" });
    expect(screen.queryByRole("link", { name: order.number })).toBeNull();
  } finally {
    finishFirstPhoto();
  }

  expect(
    await screen.findByText("1 photo could not be uploaded."),
  ).toBeTruthy();
  const link = screen.getByRole("link", { name: order.number });
  expect(link.getAttribute("href")).toBe(`/work-orders/${order.id}`);
  fireEvent.click(screen.getByRole("button", { name: "Retry photo uploads" }));
  await waitFor(() =>
    expect([...uploads].sort()).toEqual([
      "first.png",
      "second.png",
      "second.png",
    ]),
  );
  await waitFor(() =>
    expect(screen.queryByText("Uploading photos…")).toBeNull(),
  );
  expect(create).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("link", { name: order.number }));
  expect(
    await screen.findByRole("heading", { name: order.number }),
  ).toBeTruthy();
  expect(screen.getByText("Socket has no power")).toBeTruthy();
  const navigation = screen.getByRole("navigation", {
    name: "Main navigation",
  });
  fireEvent.click(
    within(navigation).getByRole("link", { name: "Report a problem" }),
  );
  await screen.findByRole("heading", { name: "Report a problem" });
});

it("keeps the key for a lost response and starts a new attempt after a coverage rejection", async () => {
  const keys: (string | null)[] = [];
  server.use(
    http.post(workOrders, ({ request }) => {
      keys.push(request.headers.get("Idempotency-Key"));
      if (keys.length === 1) return HttpResponse.error();
      if (keys.length === 2)
        return HttpResponse.json({ code: "ITEM_NOT_COVERED" }, { status: 422 });
      return HttpResponse.json(
        { id: crypto.randomUUID(), number: "WO-2026-00043" },
        { status: 201 },
      );
    }),
  );
  await openReport();
  await fillReport();
  const submit = () =>
    fireEvent.click(screen.getByRole("button", { name: "Submit report" }));
  submit();
  expect(
    await screen.findByText("The report could not be submitted. Try again."),
  ).toBeTruthy();
  submit();
  expect(
    await screen.findByText(
      "This item is outside maintenance coverage. Choose a covered item to continue.",
    ),
  ).toBeTruthy();
  submit();
  expect(
    await screen.findByRole("link", { name: "WO-2026-00043" }),
  ).toBeTruthy();
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).not.toBe(keys[0]);
});

it("loads the specified client layout for platform staff", async () => {
  const { clientId, layout } = await openReport(true);
  expect(layout).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole("textbox", { name: "Client ID" }), {
    target: { value: clientId },
  });
  expect(await screen.findByRole("button", { name: "Main site" })).toBeTruthy();
  expect(layout).toHaveBeenCalledTimes(1);
});

it("reports a covered stairwell with its category when there are no items", async () => {
  const order = { id: crypto.randomUUID(), number: "WO-2026-00044" };
  const create = vi.fn(async ({ request }: { request: Request }) => {
    expect(request.headers.get("Idempotency-Key")).toBeTruthy();
    expect(await request.json()).toEqual({
      nodeId: stairwell.id,
      category: "electrical",
      title: "Stairwell lights are out",
      description: "The lower landing is dark.",
      priority: "normal",
    });
    return HttpResponse.json(order, { status: 201 });
  });
  server.use(
    http.get(endpoint("/api/property/catalog/categories"), () =>
      HttpResponse.json([
        { code: "electrical", name: { en: "Electrical", sq: "Elektrike" } },
      ]),
    ),
    http.post(workOrders, create),
  );
  await openReport();
  fireEvent.click(
    await screen.findByRole("button", { name: "Expand Main site" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Stairwell" }));
  await screen.findByText("There are no items at this location.");
  fireEvent.click(screen.getByRole("radio", { name: "Report this place" }));
  const category = await screen.findByRole("combobox", { name: "Category" });
  await screen.findByRole("option", { name: "Electrical" });
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "Stairwell lights are out" },
  });
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: "The lower landing is dark." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Submit report" }));
  await screen.findByText("Choose a category for this place.");
  expect(create).not.toHaveBeenCalled();
  fireEvent.change(category, { target: { value: "electrical" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit report" }));
  expect(
    (await screen.findByRole("link", { name: order.number })).getAttribute(
      "href",
    ),
  ).toBe("/work-orders/" + order.id);
  expect(create).toHaveBeenCalledOnce();
});
