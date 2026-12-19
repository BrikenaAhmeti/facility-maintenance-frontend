import { z } from "zod";
import {
  billingPeriod,
  registrationId,
  registrationStatus,
} from "./registration-model";

export const checkoutSessionSchema = z.object({
  id: registrationId,
  status: z.literal("awaiting_payment"),
  checkoutCredential: z.string().regex(/^[\w-]{43}$/),
  checkoutExpiresAt: z.iso.datetime({ offset: true }),
});

export const registrationVerificationSchema = z.discriminatedUnion("status", [
  checkoutSessionSchema,
  z.object({ id: registrationId, status: z.literal("pending") }),
]);

export const checkoutSchema = z.object({
  registrationRequestId: registrationId,
  status: registrationStatus,
  invoice: z
    .object({
      id: z.uuid(),
      status: z.enum(["pending", "paid", "void"]),
      currency: z.literal("EUR"),
      totalCents: z.int().nonnegative(),
      billingPeriod,
      paymentAttempt: z
        .object({
          status: z.enum(["pending", "succeeded", "failed", "cancelled"]),
        })
        .nullable(),
      receipt: z.object({ id: z.uuid() }).nullable(),
    })
    .nullable(),
});

export type CheckoutSession = z.output<typeof checkoutSessionSchema>;
export type CheckoutInvoice = NonNullable<
  z.output<typeof checkoutSchema>["invoice"]
>;
export type TestPaymentOutcome = "success" | "decline" | "cancel";
