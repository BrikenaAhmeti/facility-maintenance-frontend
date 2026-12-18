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
import App from "@/app/app";
import type { LayoutNode } from "@/features/layout/layout-model";
import { setAccessToken } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

const endpoint = (path: string) => new URL(path, location.origin).href;

afterEach(() => {
  setAccessToken(null);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("manages the selected node's items and prints authenticated QR labels", async () => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_PROPERTY_URL", "");
  await i18n.changeLanguage("en");
  window.history.replaceState(null, "", "/client/layout");
  const print = vi.fn();
  vi.stubGlobal("print", print);
  const decode = vi
    .spyOn(HTMLImageElement.prototype, "decode")
    .mockResolvedValue(undefined);

  const clientId = crypto.randomUUID();
  const root: LayoutNode = {
    id: "000000000000000000000001",
    parentId: null,
    type: "location",
    name: "Main site",
    address: "12 Main Street",
    isUnit: false,
    covered: null,
    effectiveCovered: false,
    children: [],
  };
  const room: LayoutNode = {
    ...root,
    id: "000000000000000000000002",
    parentId: root.id,
    type: "room",
    name: "Storage",
    address: null,
  };
  const socket = {
    id: "000000000000000000000003",
    name: { en: "Socket", sq: "Prizë" },
    clientId: null,
    category: "electrical",
    active: true,
  };
  const createItem = (id: string, name: string) => ({
    id,
    name,
    clientId,
    nodeId: room.id,
    itemTypeId: socket.id,
    qrCode: crypto.randomUUID(),
    archivedAt: null,
  });
  const first = createItem("000000000000000000000004", "Socket 1");
  const second = createItem("000000000000000000000005", "Socket 2");
  const third = createItem("000000000000000000000006", "Socket 3");
  let items = [first];
  const accessToken =
    "header." + btoa(JSON.stringify({ mode: "managed" })) + ".signature";
  const refreshedToken = accessToken + "-refreshed";
  const refresh = vi.fn(() =>
    HttpResponse.json({
      accessToken:
        refresh.mock.calls.length === 1 ? accessToken : refreshedToken,
    }),
  );
  const list = vi.fn(() => HttpResponse.json(items));
  const nodes = endpoint("/api/property/nodes");
  const nodeItems = nodes + "/" + room.id + "/items";
  const itemUrl = endpoint("/api/property/items");
  const create = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({
      itemTypeId: socket.id,
      quantity: 2,
    });
    items = [...items, second, third];
    return HttpResponse.json([second, third], { status: 201 });
  });
  const rename = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({ name: "Desk socket" });
    const updated = { ...second, name: "Desk socket" };
    items = items.map((item) => (item.id === second.id ? updated : item));
    return HttpResponse.json(updated);
  });
  const remove = vi.fn(() => {
    items = items.filter((item) => item.id !== third.id);
    return new HttpResponse(null, { status: 204 });
  });
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32"/></svg>';
  const qr = vi.fn(
    ({ params, request }: { params: { id: string }; request: Request }) => {
      expect(request.headers.get("Accept")).toBe("image/svg+xml");
      const authorization = request.headers.get("Authorization");
      if (authorization === "Bearer " + accessToken) {
        return HttpResponse.json({ code: "UNAUTHORIZED" }, { status: 401 });
      }
      expect(authorization).toBe("Bearer " + refreshedToken);
      expect(items.some(({ id }) => id === params.id)).toBe(true);
      return HttpResponse.text(svg, {
        headers: { "Content-Type": "image/svg+xml; charset=utf-8" },
      });
    },
  );

  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), refresh),
    http.get(endpoint("/api/v1/users/me"), () =>
      HttpResponse.json({
        userId: crypto.randomUUID(),
        orgId: clientId,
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
    http.get(nodes, () => HttpResponse.json([{ ...root, children: [room] }])),
    http.get(nodes + "/" + room.id, () =>
      HttpResponse.json({
        ...room,
        path: [root, room].map(({ id, name, type }) => ({ id, name, type })),
      }),
    ),
    http.get(nodeItems, list),
    http.post(nodeItems, create),
    http.patch(itemUrl + "/" + second.id, rename),
    http.delete(itemUrl + "/" + third.id, remove),
    http.get<{ id: string }>(itemUrl + "/:id/qr", qr),
    http.get(endpoint("/api/property/catalog/categories"), () =>
      HttpResponse.json([
        { code: socket.category, name: { en: "Electrical", sq: "Elektrike" } },
      ]),
    ),
    http.get(endpoint("/api/property/catalog/item-types"), () =>
      HttpResponse.json([
        socket,
        {
          ...socket,
          id: "000000000000000000000007",
          name: { en: "Custom socket", sq: "Prizë e personalizuar" },
          clientId,
        },
      ]),
    ),
  );

  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  await screen.findByText("Select a node to view its items.");
  expect(list).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Expand Main site" }));
  fireEvent.click(screen.getByRole("button", { name: "Storage" }));
  const panel = within(
    await screen.findByRole("region", { name: "Items in Storage" }),
  );
  await panel.findByText("Socket 1");

  fireEvent.click(panel.getByRole("button", { name: "Add items" }));
  const add = within(await screen.findByRole("dialog", { name: "Add items" }));
  fireEvent.click(await add.findByRole("radio", { name: "Socket" }));
  expect(add.queryByRole("radio", { name: "Custom socket" })).toBeNull();
  fireEvent.change(add.getByLabelText("Quantity"), { target: { value: "51" } });
  fireEvent.click(add.getByRole("button", { name: "Add items" }));
  expect(add.getByText("Enter a whole number from 1 to 50.")).toBeTruthy();
  expect(create).not.toHaveBeenCalled();
  fireEvent.change(add.getByLabelText("Quantity"), { target: { value: "2" } });
  fireEvent.click(add.getByRole("button", { name: "Add items" }));
  await panel.findByText("Socket 3");
  expect(create).toHaveBeenCalledOnce();

  fireEvent.click(panel.getByRole("button", { name: "Rename Socket 2" }));
  const renameDialog = within(
    await screen.findByRole("dialog", { name: "Rename Socket 2" }),
  );
  fireEvent.change(renameDialog.getByLabelText("Name"), {
    target: { value: " Desk socket " },
  });
  fireEvent.click(renameDialog.getByRole("button", { name: "Save name" }));
  await panel.findByText("Desk socket");
  expect(rename).toHaveBeenCalledOnce();

  fireEvent.click(panel.getByRole("button", { name: "Remove Socket 3" }));
  const removeDialog = within(
    await screen.findByRole("dialog", { name: "Remove Socket 3?" }),
  );
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(removeDialog.getByRole("button", { name: "Remove" }));
  await waitFor(() => expect(panel.queryByText("Socket 3")).toBeNull());
  expect(remove).toHaveBeenCalledOnce();

  fireEvent.click(panel.getByRole("link", { name: "QR labels" }));
  const printButton = await screen.findByRole("button", {
    name: "Print labels",
  });
  expect(window.location.pathname).toBe("/client/layout/" + room.id + "/qr");
  expect(
    screen
      .getByRole("img", { name: "QR code for Socket 1" })
      .getAttribute("src"),
  ).toBe("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
  expect(
    screen.getByRole("img", { name: "QR code for Desk socket" }),
  ).toBeTruthy();
  expect(screen.getAllByText("Main site / Storage")).toHaveLength(2);
  expect(
    qr.mock.calls.filter(([{ params }]) => params.id === first.id).length,
  ).toBeGreaterThanOrEqual(2);
  expect(refresh).toHaveBeenCalledTimes(2);
  fireEvent.click(printButton);
  await waitFor(() => expect(print).toHaveBeenCalledOnce());
  expect(decode).toHaveBeenCalledTimes(2);

  fireEvent.click(screen.getByRole("link", { name: "Back to layout" }));
  await screen.findByRole("region", { name: "Items in Storage" });
  expect(
    screen
      .getByRole("button", { name: "Storage" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
});
