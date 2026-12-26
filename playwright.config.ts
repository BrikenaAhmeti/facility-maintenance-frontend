import { defineConfig } from "@playwright/test";
import { apiPrefix, serviceRoutes } from "./src/lib/api-routes";

const live = process.env.FACILITY_E2E_LIVE === "true";
const baseURL = "http://127.0.0.1:4173";

const urls = Object.fromEntries(
  Object.entries(serviceRoutes).map(([service, { port }]) => {
    const name = `VITE_${service.toUpperCase()}_URL`;
    return [
      name,
      live
        ? process.env[name]?.trim() || `http://127.0.0.1:${port}${apiPrefix}`
        : "",
    ];
  }),
);

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: {
    baseURL,
    browserName: "chromium",
    locale: "en-US",
    actionTimeout: 12_000,
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 4173 --strictPort",
    url: baseURL,
    env: { ...urls, VITE_API_URL: "" },
  },
});
