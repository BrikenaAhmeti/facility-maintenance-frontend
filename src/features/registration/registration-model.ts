import { z } from "zod";

export const clientTypes = ["private", "building", "business"] as const;
export const maintenanceModes = ["managed", "self"] as const;
export const registrationStatuses = [
  "pending_verification",
  "pending",
  "awaiting_payment",
  "approved",
  "rejected",
] as const;

export const registrationScope = z.enum([
  "home",
  "common_areas",
  "building_with_units",
  "business",
]);
export const registrationSiteSchema = z.object({
  ref: z.uuid(),
  name: z.string(),
  city: z.string(),
  address: z.string(),
  scope: registrationScope,
});
export const billingPeriod = z.enum(["monthly", "annual"]);
export type BillingPeriod = z.output<typeof billingPeriod>;

export const registrationId = z.uuid();
export const registrationStatus = z.enum(registrationStatuses);

export const registrationReceiptSchema = z.object({
  id: registrationId,
  status: z.literal("pending_verification"),
  expiresAt: z.iso.datetime({ offset: true }),
});

export const registrationSchema = z.object({
  id: registrationId,
  organizationType: z.enum(clientTypes),
  organizationName: z.string(),
  maintenanceMode: z.enum(maintenanceModes),
  businessNumber: z.string().nullable(),
  buildingName: z.string().nullable(),
  unitCount: z.number().nullable(),
  sites: z.array(registrationSiteSchema).nullish(),
  email: z.string(),
  fullName: z.string(),
  phone: z.string().nullable(),
  status: registrationStatus,
  reason: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  reviewedAt: z.iso.datetime({ offset: true }).nullable(),
});

export const registrationPageSchema = z.object({
  data: z.array(registrationSchema),
  meta: z.object({
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    total: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
  }),
});

export type Registration = z.output<typeof registrationSchema>;
export type RegistrationStatus = z.output<typeof registrationStatus>;

export const maxRegistrationPage = 2_147_483_647;
export const resendDelayMs = 60_000;

export const formatRegistrationDate = (value: string, locale?: string) => {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
};
