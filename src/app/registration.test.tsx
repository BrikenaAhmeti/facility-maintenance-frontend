import { act, fireEvent, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import App from "@/app/app";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

const endpoint = (path: string) =>
  new URL("/api/v1/" + path, window.location.origin).href;
const requestId = "e96b9c14-34aa-4e67-8459-d2956e207fc4";

afterEach(() => vi.unstubAllEnvs());

it("submits a business registration and verifies its email, with errors on their fields", async () => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  await i18n.changeLanguage("en");
  window.history.replaceState(null, "", "/register");

  const register = vi.fn(async ({ request }: { request: Request }) => {
    const registration = await request.json();
    expect(registration).toMatchObject({
      organizationType: "business",
      maintenanceMode: "managed",
      fullName: "Business Applicant",
      organizationName: "Applicant Company",
      businessNumber: "00124",
    });
    if (register.mock.calls.length === 1) {
      return HttpResponse.json({ code: "EMAIL_IN_USE" }, { status: 409 });
    }
    return HttpResponse.json(
      {
        id: requestId,
        status: "pending_verification",
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
      },
      { status: 201 },
    );
  });
  const verify = vi.fn(async ({ request }: { request: Request }) => {
    const body = await request.json();
    if (verify.mock.calls.length === 1) {
      expect(body).toEqual({ code: "111111" });
      return HttpResponse.json(
        { code: "VERIFICATION_CODE_INVALID" },
        { status: 400 },
      );
    }
    expect(body).toEqual({ code: "012345" });
    return HttpResponse.json({ id: requestId, status: "pending" });
  });

  server.use(
    http.post(
      endpoint("auth/refresh"),
      () => new HttpResponse(null, { status: 401 }),
    ),
    http.post(endpoint("registration-requests"), register),
    http.post(
      endpoint("registration-requests/" + requestId + "/verify"),
      verify,
    ),
  );

  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  await screen.findByRole("heading", { name: "Request an account" });
  fireEvent.click(screen.getByRole("radio", { name: /^Business/ }));
  fireEvent.click(screen.getByRole("radio", { name: /^Managed/ }));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { name: "Contact details" });
  expect(screen.queryByLabelText("Building name")).toBeNull();

  const fill = (label: string, value: string) => {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  };

  fill("Full name", "Business Applicant");
  fill("Email", "existing@example.test");
  fill("Company name", "Applicant Company");
  fill("Company number", "00124");
  fireEvent.click(
    screen.getByRole("button", { name: "Send verification code" }),
  );
  const emailError = await screen.findByText(
    "This email is already linked to an account or an open request.",
  );
  expect(
    screen.getByLabelText("Email").getAttribute("aria-describedby"),
  ).toContain(emailError.id);

  fill("Email", "applicant@example.test");
  fireEvent.click(
    screen.getByRole("button", { name: "Send verification code" }),
  );
  await screen.findByRole("heading", { name: "Verify your email" });
  expect(new URLSearchParams(window.location.search).get("requestId")).toBe(
    requestId,
  );
  const resend = screen.getByRole<HTMLButtonElement>("button", {
    name: /Resend in \d+ seconds/,
  });
  expect(resend.disabled).toBe(true);

  fill("Verification code", "111111");
  fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
  const codeError = await screen.findByText(
    /The verification code is incorrect/,
  );
  expect(
    screen.getByLabelText("Verification code").getAttribute("aria-describedby"),
  ).toContain(codeError.id);
  fill("Verification code", "012345");
  fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
  await screen.findByRole("heading", { name: "Request submitted" });
  expect(verify).toHaveBeenCalledTimes(2);

  const resendFromLink = vi.fn(() =>
    HttpResponse.json(
      { code: "VERIFICATION_RESEND_RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": "45" } },
    ),
  );
  server.use(
    http.post(
      endpoint("registration-requests/" + requestId + "/resend-code"),
      resendFromLink,
    ),
  );
  await act(async () => {
    window.history.pushState(null, "", "/verify-email?requestId=" + requestId);
  });
  await screen.findByRole("heading", { name: "Verify your email" });
  fireEvent.click(screen.getByRole("button", { name: "Resend code" }));
  const retry = await screen.findByRole<HTMLButtonElement>("button", {
    name: /Resend in 45 seconds/,
  });
  expect(retry.disabled).toBe(true);
  expect(resendFromLink).toHaveBeenCalledOnce();
});
