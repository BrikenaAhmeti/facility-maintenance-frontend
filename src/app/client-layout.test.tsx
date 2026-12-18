import { fireEvent, render, screen, within } from "@testing-library/react";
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
  vi.unstubAllEnvs();
});

it("builds, edits, and deletes a client branch through Property", async () => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_PROPERTY_URL", "");
  await i18n.changeLanguage("en");
  window.history.replaceState(null, "", "/client");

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
      expect(body).toEqual({
        type: "location",
        name: root.name,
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

  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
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
  fireEvent.change(add.getByLabelText("Type"), { target: { value: "room" } });
  fireEvent.change(add.getByLabelText("Name"), {
    target: { value: "Storage" },
  });
  fireEvent.click(add.getByRole("button", { name: "Add child" }));
  await screen.findByText("Storage");
  expect(create).toHaveBeenCalledTimes(2);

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
  await screen.findByRole("heading", { name: "Add your first location" });
  expect(remove).toHaveBeenCalledOnce();
  expect(screen.queryByText("Supply room")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "SQ (Shqip)" }));
  await screen.findByRole("heading", { name: "Shto lokacionin e parë" });
  expect(screen.getByLabelText("Adresa")).toBeTruthy();
});
