import { expect, test } from "@playwright/test";

test("the 375 px platform navigation reaches failed deliveries with the keyboard", async ({
  page,
}) => {
  test.skip(
    process.env.FACILITY_E2E_LIVE === "true",
    "Run the isolated navigation check without the live service URLs.",
  );
  await page.setViewportSize({ width: 375, height: 812 });
  const admin = {
    userId: "7688bebb-75f7-4d8b-84ed-9c96c975d9ac",
    orgId: null,
    fullName: "Demo Administrator",
    email: "admin@example.test",
    phone: null,
    role: "platform_admin",
    skills: [],
    unitIds: [],
    language: "en",
    active: true,
  };
  const empty = {
    data: [],
    meta: { page: 1, pageSize: 10, total: 0, totalPages: 0 },
  };
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    (route) => {
      const { pathname } = new URL(route.request().url());
      switch (pathname) {
        case "/api/v1/auth/refresh":
          return route.fulfill({ json: { accessToken: "local-test-token" } });
        case "/api/v1/users/me":
          return route.fulfill({ json: admin });
        case "/api/notifications/notifications/unread-count":
          return route.fulfill({ json: { unreadCount: 0 } });
        case "/api/notifications/notifications/dead-letters":
        case "/api/v1/registration-requests":
        case "/api/maintenance/work-orders":
          return route.fulfill({ json: empty });
        case "/api/maintenance/dashboard/summary":
          return route.fulfill({
            json: {
              total: 0,
              open: 0,
              overdue: 0,
              urgent: 0,
              workload: 0,
              averageFirstAcknowledgementMinutes: null,
              averageCompletionMinutes: null,
            },
          });
        default:
          return route.fulfill({ status: 404 });
      }
    },
  );

  await page.goto("/admin");
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  const failures = navigation.getByRole("link", { name: "Failed deliveries" });
  await expect(failures).toBeVisible();
  await failures.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(failures).toBeFocused();
  await expect(failures).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin\/failed-deliveries$/);
  await expect(page.getByText("No failed deliveries.")).toBeVisible();
  expect(
    await page.locator("html").evaluate((html) => html.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
