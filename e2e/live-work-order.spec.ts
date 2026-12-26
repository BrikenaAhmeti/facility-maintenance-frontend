import { randomUUID } from "node:crypto";
import {
  expect,
  test,
  type APIRequestContext,
  type APIResponse,
  type Page,
} from "@playwright/test";
import { apiPrefix, serviceRoutes } from "../src/lib/api-routes";

type Service = keyof typeof serviceRoutes;
type Member = { userId: string; orgId: string | null; fullName: string };
type Appointment = {
  date: string;
  technicianId: string;
  cityCode: string;
  startMinute: number;
  endMinute: number;
};
type Rota = {
  technicians: { userId: string; cityCodes: string[] }[];
  occurrences: Appointment[];
};
type Order = {
  id: string;
  number: string;
  status: string;
  assigneeId: string | null;
};

const seedPassword = process.env.FACILITY_E2E_SEED_PASSWORD;
const mailpit = process.env.FACILITY_E2E_MAILPIT_URL;
const base = (service: Service) =>
  (
    process.env[`VITE_${service.toUpperCase()}_URL`]?.trim() ||
    `http://127.0.0.1:${serviceRoutes[service].port}${apiPrefix}`
  ).replace(/\/+$/, "");
const url = (service: Service, path: string) => base(service) + "/" + path;
const auth = (token: string) => ({ Authorization: "Bearer " + token });

const ok = async (
  request: APIRequestContext,
  service: Service,
  path: string,
  options?: Parameters<APIRequestContext["fetch"]>[1],
) => {
  const response = await request.fetch(url(service, path), options);
  expect(
    response.ok(),
    `${options?.method ?? "GET"} ${service}/${path} returned ${response.status()}`,
  ).toBe(true);
  return response;
};

const read = async <T>(response: APIResponse): Promise<T> =>
  response.json() as Promise<T>;

const signIn = async (
  page: Page,
  email: string,
  password: string,
  home: RegExp,
) => {
  if (!page.url().includes("/login")) await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const responsePromise = page.waitForResponse(
    (response) => response.url() === url("identity", "auth/login"),
    { timeout: 12_000 },
  );
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const response = await responsePromise;
  expect(response.status(), "Browser sign-in").toBe(200);
  const { accessToken } = (await response.json()) as { accessToken: string };
  await expect(page).toHaveURL(home);
  return accessToken;
};

const mailText = async (
  request: APIRequestContext,
  address: string,
  subject: string,
) => {
  let messageId = "";
  await expect
    .poll(
      async () => {
        const page = await request.get(
          new URL("/api/v1/messages?limit=100", mailpit!).href,
        );
        if (!page.ok()) return "";
        const result = await read<{
          messages: {
            ID: string;
            Subject: string;
            To: { Address: string }[];
          }[];
        }>(page);
        messageId =
          result.messages.find(
            ({ Subject, To }) =>
              Subject === subject &&
              To.some(({ Address }) => Address === address),
          )?.ID ?? "";
        return messageId;
      },
      { message: subject + " reached Mailpit", timeout: 20_000 },
    )
    .not.toBe("");
  const detail = await request.get(
    new URL("/api/v1/message/" + encodeURIComponent(messageId), mailpit!).href,
  );
  expect(detail.ok()).toBe(true);
  return (await read<{ Text: string }>(detail)).Text;
};

const ready = async (request: APIRequestContext) => {
  const services = Object.keys(serviceRoutes) as Service[];
  const probes = await Promise.all(
    [
      ...services.map((service): [string, string] => [
        service,
        new URL("/health", base(service)).href,
      ]),
      ["Mailpit", new URL("/readyz", mailpit!).href] as [string, string],
    ].map(async ([name, endpoint]) => {
      const response = await request
        .get(endpoint, { timeout: 3_000 })
        .catch(() => null);
      return response?.ok() ? undefined : name;
    }),
  );
  return probes.filter(Boolean);
};

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const tiranaWeekday = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  timeZone: "Europe/Tirane",
});

const prepareDispatch = async (
  request: APIRequestContext,
  admin: string,
  dispatcher: string,
  technicianId: string,
) => {
  await ok(request, "identity", "users/" + technicianId, {
    method: "PATCH",
    headers: auth(admin),
    data: { cityCodes: ["tirana"] },
  });
  const load = async () =>
    read<Rota>(
      await ok(request, "maintenance", "schedules", {
        headers: auth(dispatcher),
      }),
    );
  await expect
    .poll(
      async () =>
        (await load()).technicians.find(({ userId }) => userId === technicianId)
          ?.cityCodes,
    )
    .toContain("tirana");
  const { occurrences } = await load();
  const weekday = days.indexOf(tiranaWeekday.format(new Date())) + 1;
  if (
    occurrences.some(
      (shift) =>
        shift.technicianId === technicianId &&
        shift.cityCode === "tirana" &&
        shift.startMinute === 0 &&
        shift.endMinute === 1440 &&
        days.indexOf(
          tiranaWeekday.format(new Date(shift.date + "T12:00:00Z")),
        ) +
          1 ===
          weekday,
    )
  )
    return;

  await ok(request, "maintenance", "schedules/shifts", {
    method: "POST",
    headers: auth(dispatcher),
    data: {
      cityCode: "tirana",
      weekday,
      startMinute: 0,
      endMinute: 1440,
      technicianId,
    },
  });
};

test("verified checkout leads to a repair lifecycle and keeps self-team work isolated", async ({
  browser,
  baseURL,
  page,
  request,
}) => {
  test.skip(
    process.env.FACILITY_E2E_LIVE !== "true" || !seedPassword || !mailpit,
    "Live test needs FACILITY_E2E_LIVE=true, seeded backend services, FACILITY_E2E_SEED_PASSWORD and FACILITY_E2E_MAILPIT_URL.",
  );
  const unavailable = await ready(request);
  test.skip(
    unavailable.length > 0,
    "Live services unavailable: " + unavailable.join(", "),
  );

  const suffix = randomUUID().slice(0, 8);
  const buyerEmail = `browser-${suffix}@facility.test`;
  const site = {
    name: `Browser building ${suffix}`,
    city: "Tirana",
    address: `18 Browser Street ${suffix}`,
    scope: "home",
  };
  const [adminPage, dispatcherPage, technicianPage, selfPage] =
    await Promise.all(
      Array.from({ length: 4 }, () => browser.newPage({ baseURL })),
    );
  try {
    const adminToken = await signIn(
      adminPage,
      "admin@facility.test",
      seedPassword!,
      /\/admin$/,
    );
    await adminPage.getByRole("link", { name: "Failed deliveries" }).click();
    const failedDeliveries = adminPage.getByRole("table", {
      name: "Failed deliveries",
    });
    await expect(failedDeliveries).toBeVisible();
    await expect(failedDeliveries).toHaveAttribute("aria-busy", "false");
    const dispatchToken = await signIn(
      dispatcherPage,
      "dispatcher@facility.test",
      seedPassword!,
      /\/dispatch$/,
    );
    const techToken = await signIn(
      technicianPage,
      "electrician@facility.test",
      seedPassword!,
      /\/tech$/,
    );
    const technician = await read<Member>(
      await ok(request, "identity", "users/me", { headers: auth(techToken) }),
    );
    await prepareDispatch(
      request,
      adminToken,
      dispatchToken,
      technician.userId,
    );

    await test.step("Verify the buyer through Mailpit, settle the test invoice and activate the account", async () => {
      const plans = await read<{ id: string; code: string }[]>(
        await ok(request, "identity", "plans?mode=managed&segment=private"),
      );
      const plus = plans.find(({ code }) => code === "plus");
      expect(plus, "Published managed Plus plan").toBeDefined();
      const quote = await read<{ id: string }>(
        await ok(request, "identity", "quotes", {
          method: "POST",
          data: {
            buyerEmail,
            planVersionId: plus!.id,
            segmentCode: "private",
            sites: [
              {
                city: site.city,
                address: site.address,
                scope: site.scope,
                extras: { roundTheClock: true },
              },
            ],
          },
        }),
      );
      const { id } = await read<{ id: string }>(
        await ok(request, "identity", "registration-requests", {
          method: "POST",
          data: {
            organizationType: "private",
            maintenanceMode: "managed",
            email: buyerEmail,
            fullName: site.name,
            quoteId: quote.id,
            billingPeriod: "monthly",
            sites: [site],
            language: "en",
          },
        }),
      );
      const verification = await mailText(
        request,
        buyerEmail,
        "Verify your email address",
      );
      const code = /\b\d{6}\b/.exec(verification)?.[0];
      expect(Boolean(code), "Verification code is present in the email").toBe(
        true,
      );
      await page.goto("/verify-email?requestId=" + id);
      await page
        .getByRole("textbox", { name: "Verification code" })
        .fill(code!);
      await page
        .getByRole("button", { name: "Verify email", exact: true })
        .click();
      await expect(
        page.getByText("Test checkout. No real charges."),
      ).toBeVisible();
      await page.getByRole("button", { name: "View invoice" }).click();
      await page
        .getByRole("button", { name: "Simulate successful payment" })
        .click();
      await expect(
        page.getByRole("heading", { name: "Payment confirmed" }),
      ).toBeVisible();

      const activation = await mailText(
        request,
        buyerEmail,
        "Your registration was approved",
      );
      const token = /\/activate\?token=([\w%.-]+)/.exec(activation)?.[1];
      expect(Boolean(token), "Activation link is present in the email").toBe(
        true,
      );
      await page.goto("/activate?token=" + token);
      await page
        .getByLabel("New password", { exact: true })
        .fill(seedPassword!);
      await page
        .getByLabel("Confirm password", { exact: true })
        .fill(seedPassword!);
      await page.getByRole("button", { name: "Activate your account" }).click();
      await expect(page).toHaveURL(/\/login\?setupLayout=true$/);
    });

    const buyer = await signIn(
      page,
      buyerEmail,
      seedPassword!,
      /\/client\/layout(?:\?setup=true)?$/,
    );
    const repairTitle = "Stairwell electrical fault " + suffix;
    const orderPath =
      await test.step("Create the paid site's layout and report a covered place", async () => {
        await expect
          .poll(async () =>
            (
              await request.get(url("property", "catalog/categories"), {
                headers: auth(buyer),
              })
            ).status(),
          )
          .toBe(200);
        await page.getByLabel("Name", { exact: true }).fill(site.name);
        await page.getByLabel("City", { exact: true }).fill(site.city);
        await page.getByLabel("Address", { exact: true }).fill(site.address);
        await page
          .getByRole("button", { name: "Add location", exact: true })
          .click();
        await expect(
          page.getByRole("button", { name: site.name, exact: true }),
        ).toBeVisible();
        await page
          .getByRole("button", { name: "Add child to " + site.name })
          .click();
        const layoutDialog = page.getByRole("dialog", {
          name: "Add child to " + site.name,
        });
        await layoutDialog.getByRole("button", { name: "Shared area" }).click();
        await layoutDialog
          .getByLabel("Name", { exact: true })
          .fill("Stairwell");
        await layoutDialog
          .getByRole("button", { name: "Add child", exact: true })
          .click();
        await expect(
          page.getByRole("button", { name: "Stairwell", exact: true }),
        ).toBeVisible();
        await page
          .getByRole("button", { name: "Settings for Stairwell" })
          .click();
        const settings = page.getByRole("dialog", {
          name: "Settings for Stairwell",
        });
        const covered = settings.getByRole("radio", {
          name: "Covered",
          exact: true,
        });
        const [coverageSaved] = await Promise.all([
          page.waitForResponse(
            (response) =>
              response.url().endsWith("/coverage") &&
              response.request().method() === "PATCH",
          ),
          covered.click(),
        ]);
        expect(coverageSaved.ok(), "Stairwell coverage was saved").toBe(true);
        await expect(covered).toBeChecked();
        await settings
          .getByRole("button", { name: "Close", exact: true })
          .click();

        await page
          .getByRole("link", { name: "Report a problem", exact: true })
          .click();
        await page
          .getByRole("button", { name: "Expand " + site.name, exact: true })
          .click();
        await page
          .getByRole("button", { name: "Stairwell", exact: true })
          .click();
        await page.getByRole("radio", { name: "Report this place" }).check();
        await page
          .getByLabel("Category", { exact: true })
          .selectOption("electrical");
        await page.getByLabel("Title", { exact: true }).fill(repairTitle);
        await page
          .getByLabel("Description", { exact: true })
          .fill("The light outside the stairs stopped working.");
        const [report] = await Promise.all([
          page.waitForResponse(
            (response) =>
              response.url() === url("maintenance", "work-orders") &&
              response.request().method() === "POST",
          ),
          page.getByRole("button", { name: "Submit report" }).click(),
        ]);
        if (!report.ok()) {
          const { code } = (await report.json()) as { code?: string };
          throw new Error(
            "Reporting the stairwell returned " + (code ?? report.status()),
          );
        }
        await expect(
          page.getByRole("heading", { name: "Work order created" }),
        ).toBeVisible();
        const order = page.getByRole("link", { name: /^WO-/ });
        const href = await order.getAttribute("href");
        expect(href).toMatch(/^\/work-orders\//);
        await order.click();
        return href!;
      });

    await test.step("Assign the technician, exchange a reply, complete and reopen the repair", async () => {
      await dispatcherPage.goto(orderPath);
      await dispatcherPage
        .getByRole("button", { name: "Assign", exact: true })
        .click();
      const assignment = dispatcherPage.getByRole("dialog", {
        name: "Assign a technician",
      });
      await assignment
        .getByLabel("Technician", { exact: true })
        .selectOption(technician.userId);
      await assignment
        .getByRole("button", { name: "Assign", exact: true })
        .click();
      await expect(assignment).toBeHidden();
      await technicianPage.goto(orderPath);
      await technicianPage
        .getByRole("button", { name: "Acknowledge", exact: true })
        .click();
      await technicianPage
        .getByRole("button", { name: "Start work", exact: true })
        .click();
      const reply = "The fitting has been checked and replaced.";
      await technicianPage
        .getByRole("textbox", { name: "Your reply" })
        .fill(reply);
      await technicianPage.getByRole("button", { name: "Send reply" }).click();
      await expect(
        technicianPage.getByText(reply, { exact: true }),
      ).toBeVisible();
      await page.reload();
      await expect(page.getByText(reply, { exact: true })).toBeVisible();
      await technicianPage
        .getByRole("button", { name: "Mark as done", exact: true })
        .click();
      const done = technicianPage.getByRole("dialog", { name: "Mark as done" });
      await done
        .getByLabel("Completion notes")
        .fill("Replaced the fitting and tested the light.");
      await done
        .getByRole("button", { name: "Mark as done", exact: true })
        .click();
      await expect(done).toBeHidden();
      await page.reload();
      await page.getByRole("button", { name: "Reopen", exact: true }).click();
      const reopen = page.getByRole("dialog", { name: "Reopen" });
      await reopen
        .getByLabel("Reopening reason")
        .fill("The light went out again.");
      await reopen.getByRole("button", { name: "Reopen", exact: true }).click();
      await expect(reopen).toBeHidden();
      await expect(page.getByText("Reopened", { exact: true })).toBeVisible();
      await expect(page.getByText(reply, { exact: true })).toBeVisible();
      const saved = await read<Order>(
        await ok(request, "maintenance", orderPath.slice(1), {
          headers: auth(buyer),
        }),
      );
      expect({ status: saved.status, assigneeId: saved.assigneeId }).toEqual({
        status: "reopened",
        assigneeId: null,
      });
    });

    await test.step("A self-managed ticket is visible to its team and hidden from other tenants and dispatch", async () => {
      const selfToken = await signIn(
        selfPage,
        "admin@business.facility.test",
        seedPassword!,
        /\/client$/,
      );
      const self = await read<Member>(
        await ok(request, "identity", "users/me", { headers: auth(selfToken) }),
      );
      const nodes = await read<{ id: string }[]>(
        await ok(request, "property", "nodes?clientId=" + self.orgId, {
          headers: auth(selfToken),
        }),
      );
      const root =
        nodes[0] ??
        (await read<{ id: string }>(
          await ok(request, "property", "nodes", {
            method: "POST",
            headers: auth(selfToken),
            data: {
              type: "location",
              name: "Self team office",
              city: "Tirana",
              address: "Rruga Sami Frashëri 16",
            },
          }),
        ));
      const place = await read<{ id: string }>(
        await ok(request, "property", "nodes", {
          method: "POST",
          headers: auth(selfToken),
          data: {
            type: "area",
            parentId: root.id,
            name: "Self team room " + suffix,
            covered: true,
          },
        }),
      );
      let order: Order | undefined;
      await expect
        .poll(
          async () => {
            const response = await request.post(
              url("maintenance", "work-orders"),
              {
                headers: {
                  ...auth(selfToken),
                  "Idempotency-Key": randomUUID(),
                },
                data: {
                  nodeId: place.id,
                  category: "electrical",
                  title: "Self team repair " + suffix,
                  description: "Repair for the self-managed team.",
                },
              },
            );
            if (response.status() === 201) {
              order = await read<Order>(response);
              return true;
            }
            const { code } = await read<{ code?: string }>(response);
            expect(
              [
                "NODE_NOT_FOUND",
                "NODE_NOT_COVERED",
                "CLIENT_PLAN_UNAVAILABLE",
                "WORK_ORDER_SITE_INACTIVE",
              ].includes(code ?? ""),
              "Unexpected self-team report failure: " +
                (code ?? String(response.status())),
            ).toBe(true);
            return false;
          },
          {
            message:
              "Maintenance receives the newly covered self-team location",
          },
        )
        .toBe(true);
      if (!order)
        throw new Error("The self-team report did not return a work order");
      const selfPath = "/work-orders/" + order.id;
      await selfPage.goto(selfPath);
      await expect(
        selfPage.getByRole("heading", { name: order.number, exact: true }),
      ).toBeVisible();
      for (const outsider of [page, dispatcherPage]) {
        await outsider.goto(selfPath);
        await expect(
          outsider.getByRole("heading", { name: "Page not found" }),
        ).toBeVisible();
        await expect(
          outsider.getByText("Self team repair " + suffix),
        ).toHaveCount(0);
      }
    });
  } finally {
    await Promise.all([
      adminPage.close(),
      dispatcherPage.close(),
      technicianPage.close(),
      selfPage.close(),
    ]);
  }
});
