import { fireEvent, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import App from "@/app/app";
import type { ItemType } from "@/features/catalog/catalog-model";
import { setAccessToken } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

const endpoint = (path: string) => new URL(path, location.origin).href;

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllEnvs();
});

it("groups global types and saves bilingual catalog changes through Property", async () => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_PROPERTY_URL", "");
  await i18n.changeLanguage("en");
  window.history.replaceState(null, "", "/admin/catalog");

  const categories = [
    { code: "electrical", name: { en: "Electrical", sq: "Elektrike" } },
    { code: "plumbing", name: { en: "Plumbing", sq: "Hidraulikë" } },
  ];
  const breaker: ItemType = {
    id: "000000000000000000000001",
    category: "electrical",
    name: { en: "Circuit breaker", sq: "Ndërprerës automatik" },
    active: true,
    clientId: null,
  };
  const meter: ItemType = {
    id: "000000000000000000000002",
    category: "plumbing",
    name: { en: "Water meter", sq: "Matës uji" },
    active: true,
    clientId: null,
  };
  let items = [breaker];
  const typesUrl = endpoint("/api/property/catalog/item-types");
  const create = vi.fn(async ({ request }: { request: Request }) => {
    expect(request.headers.get("authorization")).toBe("Bearer admin-token");
    expect(await request.json()).toEqual({
      category: meter.category,
      name: meter.name,
    });
    items = [...items, meter];
    return HttpResponse.json(meter, { status: 201 });
  });
  const update = vi.fn(async ({ request }: { request: Request }) => {
    const body = (await request.json()) as Partial<
      Pick<ItemType, "name" | "active">
    >;
    items = items.map((item) =>
      item.id === meter.id ? { ...item, ...body } : item,
    );
    return HttpResponse.json(items.find(({ id }) => id === meter.id));
  });
  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), () =>
      HttpResponse.json({ accessToken: "admin-token" }),
    ),
    http.get(endpoint("/api/v1/users/me"), () =>
      HttpResponse.json({
        userId: crypto.randomUUID(),
        orgId: null,
        email: "admin@example.test",
        fullName: "Platform Admin",
        phone: null,
        skills: [],
        unitIds: [],
        role: "platform_admin",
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
      HttpResponse.json(categories),
    ),
    http.get(typesUrl, () => HttpResponse.json(items)),
    http.post(typesUrl, create),
    http.patch(typesUrl + "/" + meter.id, update),
  );

  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  await screen.findByRole("heading", { name: "Catalog" });
  const electrical = within(
    await screen.findByRole("table", { name: "Electrical" }),
  );
  expect(electrical.getByText(breaker.name.sq)).toBeTruthy();
  const plumbing = within(screen.getByRole("table", { name: "Plumbing" }));
  expect(plumbing.getByText("No item types found.")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Create item type" }));
  const createDialog = within(
    await screen.findByRole("dialog", { name: "Create item type" }),
  );
  fireEvent.change(createDialog.getByLabelText("Category"), {
    target: { value: "plumbing" },
  });
  fireEvent.change(createDialog.getByLabelText("English name"), {
    target: { value: meter.name.en },
  });
  fireEvent.change(createDialog.getByLabelText("Albanian name"), {
    target: { value: meter.name.sq },
  });
  fireEvent.click(
    createDialog.getByRole("button", { name: "Create item type" }),
  );
  await plumbing.findByText(meter.name.en);
  expect(create).toHaveBeenCalledOnce();

  fireEvent.click(plumbing.getByRole("button", { name: "Rename" }));
  const renameDialog = within(
    await screen.findByRole("dialog", { name: "Rename item type" }),
  );
  const name = { en: "Digital water meter", sq: "Matës digjital uji" };
  fireEvent.change(renameDialog.getByLabelText("English name"), {
    target: { value: name.en },
  });
  fireEvent.change(renameDialog.getByLabelText("Albanian name"), {
    target: { value: name.sq },
  });
  fireEvent.click(renameDialog.getByRole("button", { name: "Save name" }));
  await plumbing.findByText(name.sq);
  expect(items[1].name).toEqual(name);

  fireEvent.click(plumbing.getByRole("button", { name: "Deactivate" }));
  const confirm = within(
    await screen.findByRole("dialog", { name: "Deactivate item type" }),
  );
  fireEvent.click(confirm.getByRole("button", { name: "Deactivate" }));
  await plumbing.findByText("Deactivated");
  expect(plumbing.queryByRole("button", { name: "Deactivate" })).toBeNull();
  expect(update).toHaveBeenCalledTimes(2);
});
