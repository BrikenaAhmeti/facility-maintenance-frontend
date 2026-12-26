import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import {
  apiPrefix,
  notificationsSocketPath,
  serviceRoutes,
} from "./src/lib/api-routes.ts";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "happy-dom",
    setupFiles: ["./src/test/setup.ts"],
    coverage: {
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/test/**"],
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    proxy: {
      ...Object.fromEntries(
        Object.values(serviceRoutes).map(({ path, port }) => [
          `^${path}(?=/|\\?|$)`,
          {
            target: `http://127.0.0.1:${port}`,
            changeOrigin: true,
            rewrite: (url: string) => `${apiPrefix}${url.slice(path.length)}`,
          },
        ]),
      ),
      [notificationsSocketPath]: {
        target: `ws://127.0.0.1:${serviceRoutes.notifications.port}`,
        ws: true,
      },
    },
  },
});
