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
import type { Person } from "@/features/people/people-model";
import { setAccessToken } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

const endpoint = (path: string) => new URL(path, location.origin).href;

const pauseResponse = () => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait, release };
};

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllEnvs();
});

it("moves branches and edits unit settings and residents with optimistic rollback", async () => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_PROPERTY_URL", "");
  await i18n.changeLanguage("en");
  window.history.replaceState(null, "", "/client/layout");

  const main: LayoutNode = {
    id: "000000000000000000000001",
    parentId: null,
    type: "location",
    name: "Main site",
    address: "12 Main Street",
    covered: true,
    effectiveCovered: true,
    isUnit: false,
    children: [],
  };
  const annex: LayoutNode = {
    ...main,
    id: "000000000000000000000002",
    name: "Annex",
    covered: false,
    effectiveCovered: false,
  };
  const unit: LayoutNode = {
    ...main,
    id: "aaaaaaaaaaaaaaaaaaaaaaaa",
    parentId: main.id,
    type: "unit",
    name: "Unit 2",
    address: null,
    isUnit: true,
    covered: null,
  };
  const room: LayoutNode = {
    ...unit,
    id: "000000000000000000000004",
    parentId: unit.id,
    type: "room",
    name: "Storage",
    isUnit: false,
  };
  let nodes = [{ ...main, children: [{ ...unit, children: [room] }] }, annex];
  const movedUnit = {
    ...unit,
    parentId: annex.id,
    effectiveCovered: false,
    children: [{ ...room, effectiveCovered: false }],
  };

  const clientId = crypto.randomUUID();
  const account = {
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
  };
  const otherUnit = "000000000000000000000005";
  const rina: Person = {
    ...account,
    cityCodes: [],
    allSkills: false,
    manageMaintenance: false,
    userId: crypto.randomUUID(),
    role: "client_user",
    fullName: "Rina Hoxha",
    email: "rina@example.test",
    unitIds: [otherUnit, unit.id.toUpperCase()],
    language: "en",
    status: "active",
    createdAt: "2026-01-01T00:00:00Z",
  };
  const luan: Person = {
    ...rina,
    userId: crypto.randomUUID(),
    fullName: "Luan Berisha",
    email: "luan@example.test",
    unitIds: [otherUnit],
  };
  let users = [rina, luan];
  const failedDrag = pauseResponse();
  const failedMove = pauseResponse();
  const coverageSave = pauseResponse();
  const failedUnit = pauseResponse();
  const failedRemoval = pauseResponse();
  const unitUrl = endpoint("/api/property/nodes/" + unit.id);
  const move = vi.fn(async ({ request }: { request: Request }) => {
    expect(await request.json()).toEqual({ parentId: annex.id });
    if (move.mock.calls.length === 1) {
      await failedDrag.wait;
      return HttpResponse.json(
        { code: "NODE_SITE_LIMIT_REACHED", details: { limit: 500 } },
        { status: 409 },
      );
    }
    if (move.mock.calls.length === 2) {
      await failedMove.wait;
      return HttpResponse.json({ code: "HTTP_ERROR" }, { status: 422 });
    }
    nodes = [main, { ...annex, children: [movedUnit] }];
    return HttpResponse.json(movedUnit);
  });

  const updateResident = vi.fn(
    async ({
      request,
      params,
    }: {
      request: Request;
      params: { id: string };
    }) => {
      const unitIds =
        params.id === rina.userId ? [otherUnit] : [otherUnit, unit.id];
      expect(await request.json()).toEqual({ unitIds });
      if (updateResident.mock.calls.length === 1) {
        await failedRemoval.wait;
        return HttpResponse.json({ code: "HTTP_ERROR" }, { status: 409 });
      }
      users = users.map((person) =>
        person.userId === params.id ? { ...person, unitIds } : person,
      );
      return HttpResponse.json(
        users.find(({ userId }) => userId === params.id),
      );
    },
  );

  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), () =>
      HttpResponse.json({ accessToken: "client-token" }),
    ),
    http.get(endpoint("/api/v1/users/me"), () => HttpResponse.json(account)),
    http.get(endpoint("/api/property/nodes"), () => HttpResponse.json(nodes)),
    http.patch(unitUrl + "/move", move),
    http.patch(unitUrl + "/coverage", async ({ request }) => {
      expect(await request.json()).toEqual({ covered: true });
      await coverageSave.wait;
      const coveredUnit = {
        ...movedUnit,
        covered: true,
        effectiveCovered: true,
        children: [room],
      };
      nodes = [main, { ...annex, children: [coveredUnit] }];
      return HttpResponse.json(coveredUnit);
    }),
    http.patch(unitUrl + "/unit", async ({ request }) => {
      expect(await request.json()).toEqual({ isUnit: false });
      await failedUnit.wait;
      return HttpResponse.json({ code: "HTTP_ERROR" }, { status: 409 });
    }),
    http.get(endpoint("/api/v1/users"), ({ request }) => {
      const params = new URL(request.url).searchParams;
      expect(params.get("role")).toBe("client_user");
      expect(params.has("orgId")).toBe(false);
      const page = Number(params.get("page"));
      return HttpResponse.json({
        data: [users[page - 1]],
        meta: {
          page,
          pageSize: 1,
          total: users.length,
          totalPages: users.length,
        },
      });
    }),
    http.patch<{ id: string }>(endpoint("/api/v1/users/:id"), updateResident),
  );

  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

  try {
    fireEvent.click(
      await screen.findByRole("button", { name: "Expand Main site" }),
    );
    const branch = (name: string) =>
      within(
        screen
          .getByText(name, { selector: "button[aria-pressed]" })
          .closest("li")!,
      );
    const dataTransfer = new DataTransfer();
    fireEvent.dragStart(screen.getByRole("button", { name: "Unit 2" }), {
      dataTransfer,
    });
    const destination = screen.getByRole("button", { name: "Annex" });
    fireEvent.dragOver(destination, { dataTransfer });
    fireEvent.drop(destination, { dataTransfer });
    await waitFor(() =>
      expect(branch("Annex").getByText("Unit 2")).toBeTruthy(),
    );
    failedDrag.release();
    await screen.findByText("This site allows up to 500 active nodes.");
    expect(branch("Main site").getByText("Unit 2")).toBeTruthy();
    expect(branch("Annex").queryByText("Unit 2")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Move Unit 2" }));
    const picker = within(
      await screen.findByRole("dialog", { name: "Move Unit 2" }),
    );
    expect(
      picker.getByRole<HTMLInputElement>("radio", { name: "Unit 2" }).disabled,
    ).toBe(true);
    expect(
      picker.getByRole<HTMLInputElement>("radio", { name: "Storage" }).disabled,
    ).toBe(true);
    expect(
      picker.getByRole<HTMLInputElement>("radio", { name: "Top level" })
        .disabled,
    ).toBe(true);
    fireEvent.click(picker.getByRole("radio", { name: "Annex" }));
    fireEvent.click(picker.getByRole("button", { name: "Move" }));

    await waitFor(() =>
      expect(branch("Annex").getByText("Unit 2")).toBeTruthy(),
    );
    failedMove.release();
    await picker.findByText("Could not move the node.");
    expect(branch("Main site").getByText("Unit 2")).toBeTruthy();
    fireEvent.click(picker.getByRole("button", { name: "Move" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Move Unit 2" })).toBeNull(),
    );
    expect(branch("Annex").getByText("Unit 2")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Settings for Unit 2" }),
    );
    const settings = within(
      await screen.findByRole("dialog", { name: "Settings for Unit 2" }),
    );
    expect(
      settings.getByRole<HTMLInputElement>("radio", {
        name: "Inherit (Not covered)",
      }).checked,
    ).toBe(true);
    fireEvent.click(settings.getByRole("radio", { name: "Covered" }));
    await waitFor(() =>
      expect(
        settings.getByRole<HTMLInputElement>("radio", { name: "Covered" })
          .checked,
      ).toBe(true),
    );
    coverageSave.release();
    const unitToggle = settings.getByRole<HTMLInputElement>("checkbox", {
      name: "Unit",
    });
    await waitFor(() => expect(unitToggle.disabled).toBe(false));
    fireEvent.click(unitToggle);
    await waitFor(() =>
      expect(settings.queryByRole("heading", { name: "Residents" })).toBeNull(),
    );
    failedUnit.release();
    await settings.findByText("Could not save the unit setting.");
    expect(unitToggle.checked).toBe(true);

    fireEvent.click(
      await settings.findByRole("button", { name: "Remove Rina Hoxha" }),
    );
    await settings.findByText("No residents assigned.");
    failedRemoval.release();
    await settings.findByText("Could not update the resident assignment.");
    fireEvent.click(
      settings.getByRole("button", { name: "Remove Rina Hoxha" }),
    );
    const available = await settings.findByRole<HTMLSelectElement>("combobox", {
      name: "Client user",
    });
    await waitFor(() => expect(available.disabled).toBe(false));
    fireEvent.change(available, { target: { value: luan.userId } });
    fireEvent.click(settings.getByRole("button", { name: "Add resident" }));
    await settings.findByRole("button", { name: "Remove Luan Berisha" });
    await waitFor(() =>
      expect(
        settings.getByRole<HTMLButtonElement>("button", { name: "Close" })
          .disabled,
      ).toBe(false),
    );
    expect(updateResident).toHaveBeenCalledTimes(3);
    fireEvent.click(settings.getByRole("button", { name: "Close" }));

    fireEvent.click(screen.getByRole("button", { name: "Expand Unit 2" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Settings for Storage" }),
    );
    const childSettings = within(
      await screen.findByRole("dialog", { name: "Settings for Storage" }),
    );
    expect(
      childSettings.getByRole<HTMLInputElement>("radio", {
        name: "Inherit (Covered)",
      }).checked,
    ).toBe(true);
    expect(
      childSettings.queryByRole("heading", { name: "Residents" }),
    ).toBeNull();
  } finally {
    failedDrag.release();
    failedMove.release();
    coverageSave.release();
    failedUnit.release();
    failedRemoval.release();
  }
});
