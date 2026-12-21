import { z } from "zod";
import { subscriptionSelectionSchema } from "@/features/billing/subscription-change-model";
import { billingPeriod } from "@/features/registration/registration-model";
import { pageSchema } from "@/lib/page-schema";

export const billingId = z.uuid();
export const billingDate = z.iso.date();
const timestamp = z.iso.datetime({ offset: true });
const cents = z.int().nonnegative();
const currency = z.literal("EUR");
const paymentStatus = z.enum(["pending", "succeeded", "failed", "cancelled"]);

export const subscriptionSchema = z.object({
  id: billingId,
  organizationId: billingId.nullable(),
  billingPeriod,
  status: z.enum(["pending", "active", "cancelled"]),
  cancelAt: timestamp.nullable(),
  billingSuspendedAt: timestamp.nullish(),
  graceEndsAt: timestamp.nullish(),
  paidThrough: billingDate.nullable(),
  renewalOn: billingDate.nullable(),
  planVersionId: billingId.optional(),
  selection: subscriptionSelectionSchema.nullish(),
});

const receipt = z.object({ id: billingId, issuedAt: timestamp });
const invoice = z.object({
  id: billingId,
  subscriptionId: billingId,
  organizationId: billingId.nullable(),
  billingPeriod,
  status: z.enum(["pending", "paid", "void"]),
  currency,
  totalCents: cents,
  sequence: z.int().positive(),
  periods: z.int().min(1).max(12),
  createdAt: timestamp,
  renewalOn: billingDate.nullable(),
  paidThrough: billingDate.nullable(),
  receipt: receipt.nullable(),
  kind: z.enum(["initial", "renewal", "work_order", "plan_change"]).optional(),
});

export const invoicePageSchema = pageSchema(invoice);
export const correctionSchema = z.object({
  id: billingId,
  invoiceId: billingId,
  deltaCents: z.int(),
  reason: z.string(),
  recordedAt: timestamp,
});
export const invoiceDetailsSchema = invoice.extend({
  clientName: z.string(),
  lines: z.array(
    z.object({
      position: z.int(),
      code: z.enum([
        "plan_base",
        "site_plan",
        "site_scope",
        "elevator_coordination",
        "heating",
        "extra_ac",
        "urgent",
        "round_the_clock",
        "work_order_parts",
        "work_order_labor",
        "work_order_visit",
        "plan_proration",
      ]),
      quantity: z.int().positive(),
      unitPriceCents: cents,
    }),
  ),
  paymentAttempt: z
    .object({
      status: paymentStatus,
      method: z.enum(["test", "cash"]),
    })
    .nullable(),
  cash: z
    .object({
      amountCents: cents,
      reference: z.string(),
      collectedOn: billingDate,
      paidThrough: billingDate,
    })
    .nullable(),
  corrections: z.array(correctionSchema),
});

export const paymentInvoiceSchema = invoice
  .pick({
    id: true,
    subscriptionId: true,
    billingPeriod: true,
    status: true,
    currency: true,
    totalCents: true,
    receipt: true,
  })
  .extend({ paymentAttempt: z.object({ status: paymentStatus }).nullable() });
export const recoverySchema = z.object({
  subscriptionId: billingId,
  renewalOn: billingDate,
  invoice: paymentInvoiceSchema.nullable(),
});
export const recoveryTokenSchema = z.string().regex(/^[\w-]{43}$/);

export const cashPreviewSchema = z.object({
  subscriptionId: billingId,
  billingPeriod,
  periods: z.int().min(1).max(12),
  collectedOn: billingDate,
  startsOn: billingDate,
  endsAt: timestamp,
  paidThrough: billingDate,
  currency,
  amountCents: cents,
});
export const cashSettlementSchema = cashPreviewSchema.extend({
  invoiceId: billingId,
  receiptId: billingId,
  reference: z.string(),
});
export const cashPermissionSchema = z.object({
  userId: billingId,
  granted: z.boolean(),
});

export type Subscription = z.output<typeof subscriptionSchema>;
export type Invoice = z.output<typeof invoice>;
export type CashPreview = z.output<typeof cashPreviewSchema>;
export type CashPeriods = Pick<CashPreview, "periods" | "collectedOn">;
export type CashPayment = CashPeriods &
  Pick<CashPreview, "amountCents" | "startsOn"> & { reference: string };

export const billingToday = () => new Date().toISOString().slice(0, 10);

export const formatBillingDate = (date: string, language?: string) =>
  new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(date));
