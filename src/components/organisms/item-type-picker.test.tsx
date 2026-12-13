import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { StrictMode, useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { ToastProvider } from "@/app/toast-provider";
import { ItemTypePicker } from "@/components/organisms/item-type-picker";
import type { ItemType } from "@/features/catalog/catalog-model";
import { setAccessToken } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

vi.mock("@/features/auth/auth-context", () => ({
  useAuth: () => ({ user: { role: "client_admin", orgId: "test-client" } }),
}));

const endpoint = (path: string) =>
  new URL("/api/property/catalog/" + path, location.origin).href;
const setMode = (mode: "self" | "managed") =>
  setAccessToken("header." + btoa(JSON.stringify({ mode })) + ".signature");

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllEnvs();
});

it("filters selectable types and enables custom creation when a client admin switches to self mode", async () => {
  vi.stubEnv("VITE_PROPERTY_URL", "");
  await i18n.changeLanguage("en");
  setMode("managed");

  const electrical = {
    code: "electrical",
    name: { en: "Electrical", sq: "Elektrike" },
  };
  const plumbing = {
    code: "plumbing",
    name: { en: "Plumbing", sq: "Hidraulikë" },
  };
  const faucet: ItemType = {
    id: "000000000000000000000001",
    category: plumbing.code,
    name: { en: "Faucet", sq: "Rubinet" },
    active: true,
    clientId: null,
  };
  const custom: ItemType = {
    ...faucet,
    id: "000000000000000000000004",
    name: { en: "Booster pump", sq: "Pompë përforcuese" },
    clientId: "test-client",
  };
  const items = [
    faucet,
    {
      ...faucet,
      id: "000000000000000000000002",
      name: { en: "Drain", sq: "Kullues" },
      active: false,
    },
    {
      ...faucet,
      id: "000000000000000000000003",
      category: electrical.code,
      name: { en: "Outlet", sq: "Prizë" },
    },
  ];
  const create = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({
      category: plumbing.code,
      name: custom.name,
    });
    items.push(custom);
    return HttpResponse.json(custom, { status: 201 });
  });
  server.use(
    http.get(endpoint("categories"), () =>
      HttpResponse.json([electrical, plumbing]),
    ),
    http.get(endpoint("item-types"), () => HttpResponse.json(items)),
    http.post(endpoint("item-types"), create),
  );
  const select = vi.fn();
  const parentSubmit = vi.fn();
  const PickerForm = () => {
    const [value, setValue] = useState<string | null>(null);
    return (
      <form onSubmit={parentSubmit}>
        <ItemTypePicker
          value={value}
          onChange={(id) => {
            setValue(id);
            select(id);
          }}
        />
      </form>
    );
  };
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <PickerForm />
        </ToastProvider>
      </QueryClientProvider>
    </StrictMode>,
  );

  await screen.findByRole("radio", { name: "Faucet" });
  expect(screen.queryByRole("radio", { name: "Drain" })).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Create custom item type" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "Plumbing" }));
  expect(screen.queryByRole("radio", { name: "Outlet" })).toBeNull();
  fireEvent.change(
    screen.getByRole("searchbox", { name: "Search item types" }),
    {
      target: { value: "rubinet" },
    },
  );
  fireEvent.click(screen.getByRole("radio", { name: "Faucet" }));
  expect(select).toHaveBeenLastCalledWith(faucet.id);

  act(() => setMode("self"));
  fireEvent.click(
    screen.getByRole("button", { name: "Create custom item type" }),
  );
  const dialog = within(
    await screen.findByRole("dialog", { name: "Create custom item type" }),
  );
  expect(
    dialog.getByRole<HTMLSelectElement>("combobox", { name: "Category" }).value,
  ).toBe(plumbing.code);
  fireEvent.change(dialog.getByLabelText("English name"), {
    target: { value: custom.name.en },
  });
  fireEvent.change(dialog.getByLabelText("Albanian name"), {
    target: { value: custom.name.sq },
  });
  fireEvent.click(
    dialog.getByRole("button", { name: "Create custom item type" }),
  );
  const added = await screen.findByRole<HTMLInputElement>("radio", {
    name: /Booster pump/,
  });
  expect(added.checked).toBe(true);
  expect(select).toHaveBeenLastCalledWith(custom.id);
  expect(parentSubmit).not.toHaveBeenCalled();
  expect(create).toHaveBeenCalledOnce();

  act(() => setMode("managed"));
  expect(
    screen.queryByRole("button", { name: "Create custom item type" }),
  ).toBeNull();
});
