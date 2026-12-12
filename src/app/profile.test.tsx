import { fireEvent, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { afterEach, expect, it, vi } from "vitest";
import App from "@/app/app";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { setAccessToken } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

const endpoint = (path: string) => new URL(path, window.location.origin).href;

afterEach(async () => {
  setAccessToken(null);
  vi.unstubAllEnvs();
  await i18n.changeLanguage("en");
});

it("saves profile details and language, validates password rules, and signs out after a password change", async () => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  await i18n.changeLanguage("en");
  window.history.replaceState(null, "", "/client");

  const user: CurrentUser = {
    userId: "client-user",
    orgId: "client-organization",
    fullName: "Client User",
    email: "client@example.test",
    phone: "+383 44 123 456",
    role: "client_user",
    skills: [],
    unitIds: [],
    language: "en",
    active: true,
  };
  const savedUser: CurrentUser = {
    ...user,
    fullName: "Updated User",
    phone: null,
    language: "sq",
  };
  const profile = vi.fn(async ({ request }: { request: Request }) => {
    expect(request.headers.get("authorization")).toBe("Bearer restored");
    expect(await request.json()).toEqual({
      fullName: savedUser.fullName,
      phone: savedUser.phone,
      language: savedUser.language,
    });
    return HttpResponse.json(savedUser);
  });

  const newPassword = "a longer password";
  const updatePassword = vi.fn(async ({ request }: { request: Request }) => {
    expect(request.headers.get("authorization")).toBe("Bearer restored");
    expect(await request.json()).toEqual({
      currentPassword: "existing-password",
      newPassword,
    });
    return new HttpResponse(null, { status: 204 });
  });
  const logout = vi.fn(() => new HttpResponse(null, { status: 204 }));

  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), () =>
      HttpResponse.json({ accessToken: "restored" }),
    ),
    http.get(endpoint("/api/v1/users/me"), () => HttpResponse.json(user)),
    http.patch(endpoint("/api/v1/users/me"), profile),
    http.patch(endpoint("/api/v1/users/me/password"), updatePassword),
    http.post(endpoint("/api/v1/auth/logout"), logout),
  );

  render(<App />);
  await screen.findByRole("heading", { name: "Client workspace" });
  fireEvent.click(screen.getByLabelText("Account menu for Client User"));
  fireEvent.click(screen.getByRole("link", { name: "Profile" }));
  await screen.findByRole("heading", { name: "Profile" });

  const name = screen.getByRole<HTMLInputElement>("textbox", {
    name: "Full name",
  });
  const phone = screen.getByRole<HTMLInputElement>("textbox", {
    name: "Phone number",
  });
  const language = screen.getByRole<HTMLSelectElement>("combobox", {
    name: "Language",
  });
  expect([name.value, phone.value, language.value]).toEqual([
    user.fullName,
    user.phone,
    user.language,
  ]);
  fireEvent.change(name, { target: { value: "  Updated User  " } });
  fireEvent.change(phone, { target: { value: "" } });
  fireEvent.change(language, { target: { value: "sq" } });
  expect(document.documentElement.lang).toBe("en");
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await screen.findByRole("heading", { name: "Profili" });
  expect(profile).toHaveBeenCalledOnce();
  expect(document.documentElement.lang).toBe("sq");
  expect(localStorage.getItem("facility-maintenance.language")).toBe("sq");
  expect(
    screen.getByLabelText("Menyja e llogarisë për Updated User"),
  ).toBeTruthy();
  expect(name.value).toBe(savedUser.fullName);

  const rules = screen.getByRole("list", { name: "Kushtet e fjalëkalimit" });
  const metCount = () =>
    within(rules)
      .getAllByRole("listitem")
      .filter(({ textContent }) => textContent?.startsWith("✓")).length;
  expect(metCount()).toBe(0);
  fireEvent.change(screen.getByLabelText("Fjalëkalimi aktual"), {
    target: { value: "existing-password" },
  });
  fireEvent.change(screen.getByLabelText("Fjalëkalimi i ri"), {
    target: { value: "short" },
  });
  expect(metCount()).toBe(1);
  fireEvent.change(screen.getByLabelText("Fjalëkalimi i ri"), {
    target: { value: newPassword },
  });
  expect(metCount()).toBe(2);
  fireEvent.change(screen.getByLabelText("Konfirmo fjalëkalimin"), {
    target: { value: newPassword },
  });
  expect(metCount()).toBe(3);

  fireEvent.click(screen.getByRole("button", { name: "Ndrysho fjalëkalimin" }));
  await screen.findByRole("heading", { name: "Hyr" });
  expect(updatePassword).toHaveBeenCalledOnce();
  expect(logout).toHaveBeenCalledOnce();
  expect(window.location.pathname).toBe("/login");
});
