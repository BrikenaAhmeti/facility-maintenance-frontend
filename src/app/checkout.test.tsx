import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type {
  CheckoutInvoice,
  TestPaymentOutcome,
} from "@/features/registration/checkout-model";
import { server } from "@/test/setup";

const requestId = "e96b9c14-34aa-4e67-8459-d2956e207fc4";
const invoiceId = "b7e749a8-bde5-464d-972a-b49f73c7b08a";
const receiptId = "dfefac5e-c9db-4fba-9ee6-499730ff43a5";
const credential = "a".repeat(43);
const verificationPath = "/verify-email?requestId=" + requestId;
const checkoutPath = "/checkout?requestId=" + requestId;
const endpoint = (path: string) =>
  new URL("/api/v1/" + path, window.location.origin).href;

const invoiceDetails: CheckoutInvoice = {
  id: invoiceId,
  currency: "EUR",
  totalCents: 7400,
  billingPeriod: "monthly",
  status: "pending",
  paymentAttempt: { status: "pending" },
  receipt: null,
};

const checkoutSession = (checkoutCredential: string) => ({
  id: requestId,
  status: "awaiting_payment",
  checkoutCredential,
  checkoutExpiresAt: new Date(Date.now() + 600_000).toISOString(),
});

const checkoutStatus = (invoice: CheckoutInvoice | null) =>
  HttpResponse.json({
    registrationRequestId: requestId,
    status: invoice?.status === "paid" ? "approved" : "awaiting_payment",
    invoice,
  });

const open = async (path: string) => {
  vi.resetModules();
  vi.stubEnv("VITE_IDENTITY_URL", "");
  window.history.replaceState(null, "", path);
  const { default: App } = await import("@/app/app");
  const { i18n } = await import("@/lib/i18n");
  await i18n.changeLanguage("en");
  return render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
};

const verifyEmail = async (code = "012345") => {
  fireEvent.change(await screen.findByLabelText("Verification code"), {
    target: { value: code },
  });
  fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
};

const mockCheckout = (beforePaymentResponse?: () => Promise<void>) => {
  let invoice: CheckoutInvoice | null = null;
  const status = vi.fn(({ request }: { request: Request }) => {
    expect(request.headers.get("authorization")).toBe("Bearer " + credential);
    return checkoutStatus(invoice);
  });
  const start = vi.fn(async ({ request }: { request: Request }) => {
    expect(request.headers.get("authorization")).toBe("Bearer " + credential);
    const body = (await request.json()) as {
      registrationRequestId: string;
      testOutcome?: TestPaymentOutcome;
    };
    expect(body).toEqual({
      registrationRequestId: requestId,
      ...(body.testOutcome && { testOutcome: body.testOutcome }),
    });
    if (
      !invoice ||
      (!body.testOutcome && invoice.paymentAttempt?.status === "failed")
    )
      invoice = invoiceDetails;
    if (body.testOutcome === "decline") {
      invoice = { ...invoice, paymentAttempt: { status: "failed" } };
    } else if (body.testOutcome === "success") {
      invoice = {
        ...invoice,
        status: "paid",
        paymentAttempt: { status: "succeeded" },
        receipt: { id: receiptId },
      };
      await beforePaymentResponse?.();
    }
    return checkoutStatus(invoice);
  });

  server.use(
    http.post(
      endpoint("auth/refresh"),
      () => new HttpResponse(null, { status: 401 }),
    ),
    http.post(
      endpoint("registration-requests/" + requestId + "/verify"),
      async ({ request }) => {
        expect(await request.json()).toEqual({ code: "012345" });
        return HttpResponse.json(checkoutSession(credential));
      },
    ),
    http.get(endpoint("checkout/" + requestId), status),
    http.post(endpoint("checkout"), start),
  );
  return { start, status };
};

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllEnvs();
});

it("keeps cash pending, ignores a false success URL, and retries a declined payment", async () => {
  const { start, status } = mockCheckout();
  const first = await open(verificationPath);
  await verifyEmail();

  await screen.findByText("Test checkout. No real charges.");
  expect(window.location.pathname + window.location.search).toBe(checkoutPath);
  fireEvent.click(screen.getByRole("link", { name: "Arrange cash payment" }));
  await screen.findByRole("heading", { name: "Cash payment" });
  fireEvent.click(screen.getByRole("button", { name: "View invoice" }));
  await screen.findByRole("heading", { name: "Payment pending" });
  expect(screen.getByText("€74.00")).toBeTruthy();
  expect(start).toHaveBeenCalledOnce();

  fireEvent.click(screen.getByRole("link", { name: "Use test checkout" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Simulate decline" }),
  );
  await screen.findByText(/The test payment was declined/);
  first.unmount();

  const reloaded = await open(checkoutPath + "&success=true");
  await screen.findByText(/The test payment was declined/);
  expect(screen.getByText(invoiceId)).toBeTruthy();
  expect(
    screen.queryByRole("heading", { name: "Payment confirmed" }),
  ).toBeNull();
  expect(start).toHaveBeenCalledTimes(2);

  fireEvent.click(screen.getByRole("button", { name: "Retry test payment" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Simulate successful payment" }),
  );
  await screen.findByRole("heading", { name: "Payment confirmed" });
  expect(screen.getByText(invoiceId)).toBeTruthy();
  expect(screen.getByText("Receipt " + receiptId)).toBeTruthy();
  expect(start).toHaveBeenCalledTimes(4);
  const readsBeforeReload = status.mock.calls.length;
  reloaded.unmount();

  await open(checkoutPath);
  await screen.findByRole("heading", { name: "Payment confirmed" });
  expect(status.mock.calls.length).toBeGreaterThan(readsBeforeReload);
  expect(start).toHaveBeenCalledTimes(4);
});

it("uses a new email verification code to resume an expired checkout session", async () => {
  const expiredCredential = "b".repeat(43);
  mockCheckout();
  const resend = vi.fn(() =>
    HttpResponse.json({ id: requestId, status: "awaiting_payment" }),
  );
  server.use(
    http.get(endpoint("checkout/" + requestId), ({ request }) => {
      if (
        request.headers.get("authorization") ===
        "Bearer " + expiredCredential
      )
        return HttpResponse.json(
          { code: "CHECKOUT_CREDENTIAL_EXPIRED" },
          { status: 401 },
        );
      expect(request.headers.get("authorization")).toBe("Bearer " + credential);
      return checkoutStatus(invoiceDetails);
    }),
    http.post(
      endpoint("registration-requests/" + requestId + "/resend-code"),
      resend,
    ),
  );
  sessionStorage.setItem(
    "facility-maintenance.checkout." + requestId,
    JSON.stringify(checkoutSession(expiredCredential)),
  );
  await open(checkoutPath);

  fireEvent.click(
    await screen.findByRole("link", { name: "Verify your email again" }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Resend code" }));
  await screen.findByText("A new verification code was sent.");
  expect(resend).toHaveBeenCalledOnce();
  await verifyEmail();
  await screen.findByText(invoiceId);
  expect(screen.getByText("€74.00")).toBeTruthy();
});

it("activates through the emailed link after the checkout tab closes during settlement", async () => {
  let finishPaymentResponse: (() => void) | undefined;
  const responseReady = new Promise<void>((resolve) => {
    finishPaymentResponse = resolve;
  });
  const settled = vi.fn(() => responseReady);
  const { start } = mockCheckout(settled);
  const activationToken = "test-activation-token";
  const password = "Checked-Account2026!";
  const activate = vi.fn(async ({ request }: { request: Request }) => {
    expect(settled).toHaveBeenCalledOnce();
    expect(await request.json()).toEqual({ token: activationToken, password });
    return new HttpResponse(null, { status: 204 });
  });
  server.use(http.post(endpoint("auth/activate"), activate));
  const { unmount } = await open(verificationPath);
  await verifyEmail();
  fireEvent.click(await screen.findByRole("button", { name: "View invoice" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Simulate successful payment" }),
  );

  try {
    await waitFor(() => expect(settled).toHaveBeenCalledOnce());
    expect(
      screen.queryByRole("heading", { name: "Payment confirmed" }),
    ).toBeNull();
    unmount();
    sessionStorage.clear();
  } finally {
    finishPaymentResponse?.();
  }

  const freshTab = await open(checkoutPath + "&success=true");
  await screen.findByRole("heading", { name: "Resume checkout" });
  expect(
    screen.getByText(/use the activation link in your email/),
  ).toBeTruthy();
  expect(
    screen.queryByRole("heading", { name: "Payment confirmed" }),
  ).toBeNull();
  expect(start).toHaveBeenCalledTimes(2);
  freshTab.unmount();

  await open("/activate?token=" + activationToken);
  await screen.findByRole("heading", { name: "Activate your account" });
  fireEvent.change(screen.getByLabelText("New password"), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: password },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Activate your account" }),
  );
  await screen.findByRole("heading", { name: "Sign in" });
  expect(activate).toHaveBeenCalledOnce();
});
