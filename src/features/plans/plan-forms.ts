import type { TFunction } from "i18next";
import { z } from "zod";
import {
  clientTypes,
  maintenanceModes,
} from "@/features/registration/registration-model";
import {
  catalogCode,
  limitKeys,
  maxPlanInteger,
  type Plan,
} from "./plan-model";

type Translate = TFunction<"plans">;
type Coverage = Plan["categoryCoverage"][number] | Plan["itemCoverage"][number];
export const coverageLevels = ["none", "emergency", "full"] as const;
type CoverageLevel = (typeof coverageLevels)[number];

export const coverageLevel = ({
  covered,
  emergencyOnly,
}: Coverage): CoverageLevel =>
  emergencyOnly ? "emergency" : covered ? "full" : "none";

const coverageFields = (level: CoverageLevel) => ({
  covered: level !== "none",
  emergencyOnly: level === "emergency",
});

const fieldCode = (t: Translate) =>
  z
    .string()
    .trim()
    .refine(
      (value) => catalogCode.safeParse(value).success,
      t("validation.code"),
    );
const label = (t: Translate) =>
  z.string().trim().min(1, t("validation.name")).max(120, t("validation.name"));

export const catalogEntryForm = (t: Translate) =>
  z.object({
    code: fieldCode(t),
    nameEn: label(t),
    nameSq: label(t),
  });

const integer = (t: Translate, min = 0) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, t("validation.integer"))
    .transform(Number)
    .pipe(
      z
        .int()
        .min(min, t("validation.integer"))
        .max(maxPlanInteger, t("validation.integer")),
    );

const price = (t: Translate) =>
  z
    .string()
    .trim()
    .regex(/^\d+(?:[.,]\d{1,2})?$/, t("validation.price"))
    .transform((value) => Math.round(Number(value.replace(",", ".")) * 100))
    .pipe(
      z
        .int()
        .min(0, t("validation.price"))
        .max(maxPlanInteger, t("validation.price")),
    );

const optional = <T extends z.ZodType>(value: T) =>
  z
    .literal("")
    .transform(() => null)
    .or(value);

const clockTime = (t: Translate) =>
  z
    .string()
    .trim()
    .regex(
      /^(?:(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?|24:00(?::00)?)$/,
      t("validation.hours"),
    )
    .transform((value) => (value.length === 5 ? value + ":00" : value));

const isTimeZone = (value: string) => {
  if (!value) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

export const planDraftForm = (t: Translate) => {
  const limit = optional(integer(t));
  const level = z.enum(coverageLevels);
  return z
    .object({
      code: fieldCode(t),
      name: label(t),
      maintenanceMode: z.enum(maintenanceModes),
      billingIntervalMonths: integer(t, 1),
      basePrice: price(t),
      includedSites: integer(t),
      extraSitePrice: price(t),
      segmentCodes: z.array(catalogCode),
      limits: z.object({
        maxNodes: limit,
        maxTechnicians: limit,
        maxNodesPerSite: limit,
        visitsPerSitePerYear: limit,
        registeredAcUnitsPerSite: limit,
        acCleaningsPerSitePerYear: limit,
      }),
      categoryCoverage: z.array(
        z.object({ categoryCode: fieldCode(t), level }),
      ),
      itemCoverage: z.array(
        z.object({
          itemTypeId: z
            .string()
            .trim()
            .min(1, t("validation.item"))
            .max(128, t("validation.item")),
          level,
        }),
      ),
      serviceHours: z.array(
        z
          .object({
            isoWeekday: z.int().min(1).max(7),
            opensAt: clockTime(t),
            closesAt: clockTime(t),
            timeZone: z
              .string()
              .trim()
              .refine(isTimeZone, t("validation.timeZone")),
          })
          .refine(
            ({ opensAt, closesAt }) => opensAt < closesAt,
            t("validation.hoursOrder"),
          ),
      ),
      addOns: z.array(
        catalogEntryForm(t).extend({
          price: optional(price(t)),
          requiredCategoryCode: optional(fieldCode(t)),
          segmentCodes: z.array(catalogCode),
          extendsHours24x7: z.boolean(),
        }),
      ),
    })
    .transform(
      ({ basePrice, includedSites, extraSitePrice, limits, ...form }) => ({
        ...form,
        basePriceCents: basePrice,
        sitePricing: { includedSites, extraSitePriceCents: extraSitePrice },
        limits: Object.values(limits).every((value) => value === null)
          ? null
          : limits,
        categoryCoverage: form.categoryCoverage.map(
          ({ categoryCode, level }) => ({
            categoryCode,
            ...coverageFields(level),
          }),
        ),
        itemCoverage: form.itemCoverage.map(({ itemTypeId, level }) => ({
          itemTypeId,
          ...coverageFields(level),
        })),
        addOns: form.addOns.map(({ price, ...addOn }) => ({
          ...addOn,
          priceCents: price,
        })),
      }),
    )
    .refine(
      ({ categoryCoverage, itemCoverage, addOns, serviceHours }) =>
        [
          categoryCoverage.map(({ categoryCode }) => categoryCode),
          itemCoverage.map(({ itemTypeId }) => itemTypeId),
          addOns.map(({ code }) => code),
          serviceHours.map(
            ({ isoWeekday, opensAt }) => `${isoWeekday} ${opensAt}`,
          ),
        ].every((keys) => new Set(keys).size === keys.length),
      t("validation.duplicateTerms"),
    )
    .refine(
      ({ addOns, segmentCodes }) =>
        addOns.every((addOn) =>
          addOn.segmentCodes.every((code) => segmentCodes.includes(code)),
        ),
      t("validation.addOnSegments"),
    );
};

const priceText = (cents?: number | null) =>
  cents == null ? "" : String(cents / 100);

export const draftRow = <T>(value: T): { key: string; value: T } => ({
  key: crypto.randomUUID(),
  value,
});

export const initialPlanDraft = (plan?: Plan) => ({
  code: plan?.code ?? "",
  name: plan?.name ?? "",
  maintenanceMode: plan?.maintenanceMode ?? "managed",
  billingIntervalMonths: String(plan?.billingIntervalMonths ?? 1),
  basePrice: priceText(plan?.basePriceCents),
  includedSites: String(plan?.sitePricing?.includedSites ?? 0),
  extraSitePrice: priceText(plan?.sitePricing?.extraSitePriceCents),
  segmentCodes: plan?.segmentCodes ?? [],
  limits: Object.fromEntries(
    limitKeys.map((key) => [key, String(plan?.limits?.[key] ?? "")]),
  ) as Record<(typeof limitKeys)[number], string>,
  categoryCoverage: (plan?.categoryCoverage ?? []).map((row) =>
    draftRow({ categoryCode: row.categoryCode, level: coverageLevel(row) }),
  ),
  itemCoverage: (plan?.itemCoverage ?? []).map((row) =>
    draftRow({ itemTypeId: row.itemTypeId, level: coverageLevel(row) }),
  ),
  serviceHours: (plan?.serviceHours ?? []).map(draftRow),
  addOns: (plan?.addOns ?? []).map(
    ({ priceCents, requiredCategoryCode, ...row }) =>
      draftRow({
        ...row,
        price: priceText(priceCents),
        requiredCategoryCode: requiredCategoryCode ?? "",
      }),
  ),
});

export type PlanDraftFields = ReturnType<typeof initialPlanDraft>;

export const catalogSegmentForm = (t: Translate) =>
  catalogEntryForm(t).extend({
    organizationType: z.enum(clientTypes, t("validation.clientType")),
  });
