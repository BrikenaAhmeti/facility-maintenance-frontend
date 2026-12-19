import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { afterEach, expect, it, vi } from "vitest";
import App from "@/app/app";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { setAccessToken } from "@/lib/api-client";
import { brandLogos, defaultBrandPalette } from "@/lib/brand";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

afterEach(async () => {
  setAccessToken(null);
  vi.unstubAllEnvs();
  await i18n.changeLanguage("en");
});

it("previews each palette with its shell logo and resets in either language", async () => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  await i18n.changeLanguage("en");
  window.history.replaceState(null, "", "/client");
  const endpoint = (path: string) => new URL(path, window.location.origin).href;
  const user: CurrentUser = {
    userId: "client-user",
    orgId: "client-organization",
    fullName: "Client User",
    email: "client@example.test",
    phone: null,
    role: "client_user",
    skills: [],
    unitIds: [],
    language: "en",
    active: true,
  };
  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), () =>
      HttpResponse.json({ accessToken: "settings-session" }),
    ),
    http.get(endpoint("/api/v1/users/me"), () => HttpResponse.json(user)),
  );

  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Settings" }));
  await screen.findByRole("heading", { name: "Settings" });

  const shellLogo = () =>
    within(screen.getByRole("banner")).getByRole("img", { name: "DomusCare" });
  const previews = [
    ["oxblood-and-sand", "Oxblood & Sand"],
    ["midnight-and-brass", "Midnight & Brass"],
    ["charcoal-and-terracotta", "Charcoal & Terracotta"],
  ] as const;

  expect(document.title).toBe("DomusCare");
  expect(shellLogo().getAttribute("src")).toBe(brandLogos[defaultBrandPalette]);
  for (const [palette, name] of previews) {
    const radio = screen.getByRole<HTMLInputElement>("radio", { name });
    fireEvent.click(radio);
    await waitFor(() => {
      expect(radio.checked).toBe(true);
      expect(shellLogo().getAttribute("src")).toBe(brandLogos[palette]);
    });
  }

  fireEvent.click(screen.getByRole("button", { name: "SQ (Shqip)" }));
  await screen.findByRole("heading", { name: "Cilësimet" });
  expect(document.documentElement.lang).toBe("sq");
  expect(
    screen.getByRole<HTMLInputElement>("radio", { name: "Qymyr dhe terrakotë" })
      .checked,
  ).toBe(true);
  fireEvent.click(
    screen.getByRole("button", { name: "Rikthe pamjen fillestare" }),
  );
  await waitFor(() => {
    expect(shellLogo().getAttribute("src")).toBe(
      brandLogos[defaultBrandPalette],
    );
    expect(new URLSearchParams(window.location.search).has("palette")).toBe(
      false,
    );
  });
});
