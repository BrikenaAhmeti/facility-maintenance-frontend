import { fireEvent, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { LayoutNode } from "@/features/layout/layout-model";
import { server } from "@/test/setup";

const endpoint = (path: string) => new URL(path, location.origin).href;

afterEach(async () => {
  const { setAccessToken } = await import("@/lib/api-client");
  setAccessToken(null);
  vi.unstubAllEnvs();
});

const open = async (path: string) => {
  vi.resetModules();
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_PROPERTY_URL", "");
  vi.stubEnv("VITE_MAINTENANCE_URL", "");
  window.history.replaceState(null, "", path);
  const { default: App } = await import("@/app/app");
  const { i18n } = await import("@/lib/i18n");
  await i18n.changeLanguage("en");
  return render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
};

it("retries the first layout read while the new membership is syncing", async () => {
  const read = vi
    .fn()
    .mockReturnValueOnce(
      HttpResponse.json({ code: "CLIENT_ACCESS_DENIED" }, { status: 403 }),
    )
    .mockReturnValue(HttpResponse.json([]));
  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), () =>
      HttpResponse.json({ accessToken: "client-token" }),
    ),
    http.get(endpoint("/api/v1/users/me"), () =>
      HttpResponse.json({
        userId: crypto.randomUUID(),
        orgId: crypto.randomUUID(),
        email: "new@example.test",
        fullName: "New client",
        phone: null,
        skills: [],
        unitIds: [],
        role: "client_admin",
        active: true,
        language: "en",
      }),
    ),
    http.get(endpoint("/api/property/nodes"), read),
  );

  await open("/client/layout?setup=true");
  expect(
    await screen.findByRole(
      "heading",
      { name: "Add your first location" },
      { timeout: 4_000 },
    ),
  ).toBeTruthy();
  expect(read).toHaveBeenCalledTimes(2);
});

it("builds, edits, and deletes a client branch through Property", async () => {
  const root: LayoutNode = {
    id: "000000000000000000000001",
    parentId: null,
    type: "location",
    name: "Main site",
    address: "12 Main Street",
    city: "Tirana",
    siteRef: crypto.randomUUID(),
    siteBinding: "bound",
    isUnit: false,
    covered: null,
    effectiveCovered: false,
    children: [],
  };
  const room: LayoutNode = {
    id: "000000000000000000000002",
    parentId: root.id,
    type: "room",
    name: "Storage",
    address: null,
    isUnit: false,
    covered: null,
    effectiveCovered: false,
    children: [],
  };
  let nodes: LayoutNode[] = [];
  const nodeUrl = endpoint("/api/property/nodes");
  const create = vi.fn(async ({ request }: { request: Request }) => {
    expect(request.headers.get("authorization")).toBe("Bearer client-token");
    const body: unknown = await request.json();
    if (nodes.length === 0) {
      if (create.mock.calls.length === 1) {
        expect(body).toEqual({
          type: "location",
          name: root.name,
          city: root.city,
          address: "99 Unpaid Street",
        });
        return HttpResponse.json(
          { code: "NODE_PAID_SITE_REQUIRED" },
          { status: 422 },
        );
      }
      expect(body).toEqual({
        type: "location",
        name: root.name,
        city: root.city,
        address: root.address,
      });
      nodes = [root];
      return HttpResponse.json(root, { status: 201 });
    }
    expect(body).toEqual({ type: "room", name: room.name, parentId: root.id });
    nodes = [{ ...root, children: [room] }];
    return HttpResponse.json(room, { status: 201 });
  });
  const rename = vi.fn(async ({ request }: { request: Request }) => {
    const body = (await request.json()) as { name: string };
    if (body.name === "Lobby") {
      return HttpResponse.json({ code: "NODE_NAME_IN_USE" }, { status: 409 });
    }
    expect(body).toEqual({ name: "Supply room" });
    const saved = { ...room, name: body.name };
    nodes = [{ ...root, children: [saved] }];
    return HttpResponse.json(saved);
  });
  const remove = vi.fn(() => {
    if (remove.mock.calls.length === 1)
      return HttpResponse.json(
        { code: "NODE_HAS_OPEN_WORK_ORDERS" },
        { status: 409 },
      );
    nodes = [];
    return new HttpResponse(null, { status: 204 });
  });
  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), () =>
      HttpResponse.json({ accessToken: "client-token" }),
    ),
    http.get(endpoint("/api/v1/users/me"), () =>
      HttpResponse.json({
        userId: crypto.randomUUID(),
        orgId: crypto.randomUUID(),
        email: "admin@example.test",
        fullName: "Client Admin",
        phone: null,
        skills: [],
        unitIds: [],
        role: "client_admin",
        active: true,
        language: "en",
      }),
    ),
    http.get(nodeUrl, ({ request }) => {
      expect(request.headers.get("authorization")).toBe("Bearer client-token");
      return HttpResponse.json(nodes);
    }),
    http.post(nodeUrl, create),
    http.patch(nodeUrl + "/" + room.id, rename),
    http.delete(nodeUrl + "/" + root.id, remove),
  );

  await open("/client");
  fireEvent.click(await screen.findByRole("link", { name: "Property layout" }));
  await screen.findByRole("heading", { name: "Add your first location" });
  fireEvent.click(screen.getByRole("button", { name: "Add location" }));
  expect(
    screen.getByText("Enter an address between 1 and 500 characters."),
  ).toBeTruthy();
  expect(create).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: " Main site " },
  });
  fireEvent.change(screen.getByLabelText("City"), {
    target: { value: " Tirana " },
  });
  fireEvent.change(screen.getByLabelText("Address"), {
    target: { value: "99 Unpaid Street" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add location" }));
  await screen.findByText(
    "This address does not match a paid site. Check the city and address on your plan.",
  );
  expect(screen.queryByRole("button", { name: "Main site" })).toBeNull();
  fireEvent.change(screen.getByLabelText("Address"), {
    target: { value: " 12 Main Street " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add location" }));
  await screen.findByText("12 Main Street");
  expect(window.location.pathname).toBe("/client/layout");

  fireEvent.click(
    screen.getByRole("button", { name: "Add child to Main site" }),
  );
  const add = within(
    await screen.findByRole("dialog", { name: "Add child to Main site" }),
  );
  fireEvent.click(add.getByRole("button", { name: "Shared area" }));
  expect(
    add.getByRole<HTMLSelectElement>("combobox", { name: "Type" }).value,
  ).toBe("area");
  expect(
    add.getByRole<HTMLInputElement>("textbox", { name: "Name" }).value,
  ).toBe("Shared area");
  fireEvent.click(add.getByRole("button", { name: "Floor" }));
  expect(
    add.getByRole<HTMLSelectElement>("combobox", { name: "Type" }).value,
  ).toBe("floor");
  expect(
    add.getByRole<HTMLInputElement>("textbox", { name: "Name" }).value,
  ).toBe("Floor");
  fireEvent.change(add.getByLabelText("Type"), { target: { value: "room" } });
  fireEvent.change(add.getByLabelText("Name"), {
    target: { value: "Storage" },
  });
  fireEvent.click(add.getByRole("button", { name: "Add child" }));
  await screen.findByText("Storage");
  expect(create).toHaveBeenCalledTimes(3);

  const collapse = screen.getByRole("button", { name: "Collapse Main site" });
  expect(collapse.getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(collapse);
  expect(screen.queryByText("Storage")).toBeNull();
  const expand = screen.getByRole("button", { name: "Expand Main site" });
  expect(expand.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(expand);

  fireEvent.click(screen.getByRole("button", { name: "Rename Storage" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  const name = screen.getByRole<HTMLInputElement>("textbox", { name: "Name" });
  expect(name.value).toBe("Storage");
  fireEvent.change(name, { target: { value: "Lobby" } });
  fireEvent.click(screen.getByRole("button", { name: "Save name" }));
  await screen.findByText("This level already has a node with that name.");
  expect(name.value).toBe("Lobby");
  fireEvent.change(name, { target: { value: " Supply room " } });
  fireEvent.click(screen.getByRole("button", { name: "Save name" }));
  await screen.findByText("Supply room");
  expect(rename).toHaveBeenCalledTimes(2);

  const deleteButton = screen.getByRole("button", { name: "Delete Main site" });
  fireEvent.click(deleteButton);
  const confirm = within(
    await screen.findByRole("dialog", { name: "Delete Main site?" }),
  );
  expect(
    confirm.getByText("This also deletes all nodes under it."),
  ).toBeTruthy();
  fireEvent.click(confirm.getByRole("button", { name: "Cancel" }));
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(deleteButton);
  const secondConfirm = within(
    await screen.findByRole("dialog", { name: "Delete Main site?" }),
  );
  fireEvent.click(secondConfirm.getByRole("button", { name: "Delete" }));
  await secondConfirm.findByText(
    "This location or a place below it has an open work order. Those orders must be confirmed or cancelled before you can delete it.",
  );
  expect(screen.getByRole("button", { name: "Main site" })).toBeTruthy();
  fireEvent.click(secondConfirm.getByRole("button", { name: "Delete" }));
  await screen.findByRole("heading", { name: "Add your first location" });
  expect(remove).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("Supply room")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "SQ (Shqip)" }));
  await screen.findByRole("heading", { name: "Shto lokacionin e parë" });
  expect(screen.getByLabelText("Adresa")).toBeTruthy();
});

it("keeps the layout and shared issues read-only for members", async () => {
  const clientId = crypto.randomUUID();
  const commonArea: LayoutNode = {
    id: "00000000000000000000000a",
    parentId: null,
    type: "location",
    name: "Main building",
    address: "12 Main Street",
    isUnit: false,
    covered: true,
    effectiveCovered: true,
    siteBinding: "bound",
    siteRef: crypto.randomUUID(),
    children: [],
  };
  const shared = vi.fn(({ request }: { request: Request }) => {
    expect(request.headers.get("authorization")).toBe("Bearer member-token");
    return HttpResponse.json([
      {
        number: "WO-2026-00042",
        place: "Main building / Stairwell",
        category: "electrical",
        status: "reported",
        description: "Private details",
        attachments: [{ downloadUrl: "https://storage.example.test/private" }],
      },
    ]);
  });
  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), () =>
      HttpResponse.json({ accessToken: "member-token" }),
    ),
    http.get(endpoint("/api/v1/users/me"), () =>
      HttpResponse.json({
        userId: crypto.randomUUID(),
        orgId: clientId,
        email: "member@example.test",
        fullName: "Client Member",
        phone: null,
        skills: [],
        unitIds: [],
        role: "client_user",
        active: true,
        language: "en",
      }),
    ),
    http.get(endpoint("/api/property/nodes"), () =>
      HttpResponse.json([commonArea]),
    ),
    http.get(endpoint("/api/property/nodes/" + commonArea.id + "/items"), () =>
      HttpResponse.json([
        { id: "00000000000000000000000b", name: "Hall light" },
      ]),
    ),
    http.get(endpoint("/api/property/catalog/categories"), () =>
      HttpResponse.json([
        { code: "electrical", name: { en: "Electrical", sq: "Elektrike" } },
      ]),
    ),
    http.get(endpoint("/api/maintenance/work-orders/shared"), shared),
  );
  await open("/client/layout");
  const node = await screen.findByRole("button", { name: "Main building" });
  expect(node.getAttribute("draggable")).not.toBe("true");
  fireEvent.click(node);
  await screen.findByText("Hall light");
  expect(
    screen.queryByRole("button", { name: /add|move|rename|delete|remove/i }),
  ).toBeNull();
  expect(shared).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("link", { name: "Shared issues" }));
  const table = within(
    await screen.findByRole("table", { name: "Shared issues" }),
  );
  expect(
    (await table.findAllByRole("columnheader")).map(
      ({ textContent }) => textContent,
    ),
  ).toEqual(["Number", "Location", "Category", "Status"]);
  await table.findByText("Main building / Stairwell");
  await table.findByText("Electrical");
  expect(table.queryByRole("link", { name: "WO-2026-00042" })).toBeNull();
  expect(table.queryByText("Private details")).toBeNull();
  expect(window.location.search).toContain("tab=shared");
  const views = within(
    screen.getByRole("navigation", { name: "Property views" }),
  );
  expect(
    views.getByRole("link", { name: "Shared issues", current: "page" }),
  ).toBeTruthy();
  expect(
    views.getByRole("link", { name: "Layout" }).getAttribute("aria-current"),
  ).toBeNull();
});

it("offers the first paid location when a client admin signs in after activation", async () => {
  const token = "client-layout-invitation";
  const password = "Checked-Account2026!";
  const email = "layout-admin@example.test";
  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), () =>
      HttpResponse.json({}, { status: 401 }),
    ),
    http.post(endpoint("/api/v1/auth/activate"), async ({ request }) => {
      expect(await request.json()).toEqual({ token, password });
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(endpoint("/api/v1/auth/login"), () =>
      HttpResponse.json({ accessToken: "activated-client-token" }),
    ),
    http.get(endpoint("/api/v1/users/me"), () =>
      HttpResponse.json({
        userId: crypto.randomUUID(),
        orgId: crypto.randomUUID(),
        email,
        fullName: "Client Admin",
        phone: null,
        skills: [],
        unitIds: [],
        role: "client_admin",
        active: true,
        language: "en",
      }),
    ),
    http.get(endpoint("/api/property/nodes"), () => HttpResponse.json([])),
  );
  await open("/activate?token=" + token);
  fireEvent.change(await screen.findByLabelText("New password"), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: password },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Activate your account" }),
  );
  await screen.findByRole("heading", { name: "Sign in" });
  expect(window.location.search).toContain("setupLayout=true");
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await screen.findByRole("heading", { name: "Add your first location" });
  expect(window.location.pathname).toBe("/client/layout");
  expect(
    screen.getByText("Use the city and address from your paid plan."),
  ).toBeTruthy();
});
