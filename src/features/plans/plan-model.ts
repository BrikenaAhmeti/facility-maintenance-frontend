import { z } from "zod";
import {
  clientTypes,
  maintenanceModes,
} from "@/features/registration/registration-model";

export const catalogCode = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/);
export const maxPlanInteger = 2_147_483_647;

export const citySchema = z.object({
  code: catalogCode,
  nameEn: z.string(),
  nameSq: z.string(),
});

export const segmentSchema = citySchema.extend({
  organizationType: z.enum(clientTypes),
});

const amount = z.int().min(0).max(maxPlanInteger);
const coverage = z.object({
  covered: z.boolean(),
  emergencyOnly: z.boolean(),
});

export const limitKeys = [
  "maxNodes",
  "maxTechnicians",
  "maxNodesPerSite",
  "visitsPerSitePerYear",
  "registeredAcUnitsPerSite",
  "acCleaningsPerSitePerYear",
] as const;

const limits = z.object({
  maxNodes: amount.nullable(),
  maxTechnicians: amount.nullable(),
  maxNodesPerSite: amount.nullable(),
  visitsPerSitePerYear: amount.nullable(),
  registeredAcUnitsPerSite: amount.nullable(),
  acCleaningsPerSitePerYear: amount.nullable(),
});

export const planStatuses = ["draft", "published", "archived"] as const;

export const planSchema = z.object({
  id: z.uuid(),
  code: catalogCode,
  name: z.string(),
  version: z.int().positive(),
  maintenanceMode: z.enum(maintenanceModes),
  status: z.enum(planStatuses),
  billingIntervalMonths: z.int().positive(),
  basePriceCents: amount,
  domusCareDispatch: z.boolean(),
  segmentCodes: z.array(catalogCode),
  sitePricing: z
    .object({ includedSites: amount, extraSitePriceCents: amount })
    .nullable(),
  limits: limits.nullable(),
  categoryCoverage: z.array(coverage.extend({ categoryCode: catalogCode })),
  itemCoverage: z.array(coverage.extend({ itemTypeId: z.string() })),
  serviceHours: z.array(
    z.object({
      isoWeekday: z.int().min(1).max(7),
      opensAt: z.string(),
      closesAt: z.string(),
      timeZone: z.string(),
    }),
  ),
  addOns: z.array(
    citySchema.extend({
      priceCents: amount.nullable(),
      requiredCategoryCode: catalogCode.nullable(),
      segmentCodes: z.array(catalogCode),
      extendsHours24x7: z.boolean(),
    }),
  ),
});

export type City = z.output<typeof citySchema>;
export type Segment = z.output<typeof segmentSchema>;
export type Plan = z.output<typeof planSchema>;
export type PlanMode = Plan["maintenanceMode"];
export type PlanDraft = Omit<
  Plan,
  "id" | "version" | "status" | "domusCareDispatch"
>;

export const catalogLabel = (
  { nameEn, nameSq }: Pick<City, "nameEn" | "nameSq">,
  language?: string,
) => (language === "sq" ? nameSq : nameEn);

export const euro = (cents: number, language?: string) =>
  new Intl.NumberFormat(language, {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);

export const weekdays = [1, 2, 3, 4, 5, 6, 7] as const;

export const weekdayLabel = (day: number, language?: string) =>
  new Intl.DateTimeFormat(language, {
    weekday: "long",
    timeZone: "UTC",
  }).format(Date.UTC(1970, 0, 4 + day));
