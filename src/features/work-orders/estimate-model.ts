import type { TFunction } from "i18next";
import { z } from "zod";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import type { WorkOrder } from "./work-order-model";

const count = z.int().nonnegative();
const timestamp = z.iso.datetime({ offset: true });
const estimatePart = z.object({
  name: z.string(),
  quantity: z.int().positive(),
  unitPriceCents: count,
});
const costSchema = z.object({
  minutes: count,
  includedMinutes: count,
  excessMinutes: count,
  parts: z.array(estimatePart),
  partsCents: count,
  laborCents: count,
  additionalVisitCents: count,
  totalCents: count,
  currency: z.literal("EUR"),
});

export const estimateSchema = z.object({
  revision: z.int().positive(),
  state: z.enum(["pending", "approved", "rejected"]),
  quote: costSchema,
  reason: z.string().nullable(),
});

export const workOrderEstimateSchema = z.object({
  visit: z
    .object({
      included: z.boolean(),
      state: z.enum(["reserved", "released", "consumed"]),
    })
    .nullable(),
  estimate: estimateSchema.nullable(),
  charges: costSchema.extend({ confirmedAt: timestamp }).nullable(),
});

export type Estimate = z.output<typeof estimateSchema>;
export type EstimateCost = z.output<typeof costSchema>;
export type EstimateDecision = "approve" | "reject";

export const estimatePermissions = (order: WorkOrder, user: CurrentUser) => {
  const review = user.role === "client_admin" && user.orgId === order.clientId;
  const propose =
    order.team === "platform" &&
    user.role === "our_technician" &&
    user.userId === order.assigneeId;
  return {
    view: propose || (review && order.team === "platform"),
    propose,
    review,
  };
};

const integerInput = (min: number, message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, message)
    .transform(Number)
    .pipe(z.int().min(min, message).max(2_147_483_647, message));

export const estimateFormSchema = (t: TFunction<"work-orders">) =>
  z.object({
    minutes: integerInput(0, t("estimate.validation.minutes")),
    parts: z
      .array(
        z.object({
          name: z
            .string()
            .trim()
            .min(1, t("estimate.validation.part"))
            .max(160, t("estimate.validation.part")),
          quantity: integerInput(1, t("estimate.validation.quantity")),
          unitPriceCents: z
            .string()
            .trim()
            .regex(/^\d{1,10}(?:[.,]\d{1,2})?$/, t("estimate.validation.price"))
            .transform((value) => {
              const [euros, cents = ""] = value.split(/[.,]/);
              return Number(euros) * 100 + Number(cents.padEnd(2, "0"));
            }),
        }),
      )
      .max(100),
  });
export type EstimateInput = z.output<ReturnType<typeof estimateFormSchema>>;
