import type { TFunction } from "i18next";
import { z } from "zod";
import {
  maxPlanInteger,
  type City,
  type Plan,
  type Segment,
} from "@/features/plans/plan-model";
import { registrationScope, type Registration } from "./registration-model";

type PropertyScope = z.output<typeof registrationScope>;

export const scopesByType = {
  private: ["home"],
  building: ["common_areas", "building_with_units"],
  business: ["business"],
} satisfies Record<Registration["organizationType"], PropertyScope[]>;

export const newRegistrationSite = (scope: PropertyScope) => ({
  id: crypto.randomUUID(),
  name: "",
  city: "",
  address: "",
  scope,
  coveredUnitCount: "",
  staffCount: "",
  elevatorCoordination: false,
  heating: false,
  extraAcUnits: "",
  urgency: "" as "" | "urgent" | "roundTheClock",
});

export type RegistrationSiteValues = Omit<
  ReturnType<typeof newRegistrationSite>,
  "id"
> & { id: string };

export type RegistrationSiteInput = Pick<
  RegistrationSiteValues,
  "name" | "city" | "address" | "scope"
>;

const normalizeAddressPart = (part: string) =>
  part.trim().replace(/\s+/g, " ").normalize().toLowerCase();

export const siteAddressKey = ({
  city,
  address,
}: {
  city: string;
  address: string;
}) =>
  JSON.stringify([normalizeAddressPart(city), normalizeAddressPart(address)]);

export const eligibleSegments = (
  segments: Segment[],
  type: Registration["organizationType"],
  sites: RegistrationSiteValues[],
) => {
  const oppositeBuildingSegment = sites.some(
    ({ scope }) => scope === "building_with_units",
  )
    ? "building_shared_only"
    : "building_with_units";
  return segments.filter(
    ({ organizationType, code }) =>
      organizationType === type &&
      (type !== "building" || code !== oppositeBuildingSegment),
  );
};

const numberField = (value: string, minimum: number) =>
  /^\d+$/.test(value) &&
  Number(value) >= minimum &&
  Number(value) <= maxPlanInteger;

export const registrationSitesSchema = (
  t: TFunction<"registration">,
  cities: City[],
  requireDetails = true,
) =>
  z
    .array(
      z
        .object({
          name: z
            .string()
            .trim()
            .min(1, t("sites.required"))
            .max(120, t("sites.required")),
          city: z
            .string()
            .trim()
            .min(1, t("sites.required"))
            .max(120, t("sites.required")),
          address: z
            .string()
            .trim()
            .min(1, t("sites.required"))
            .max(254, t("sites.addressTooLong")),
          scope: registrationScope,
          coveredUnitCount: z.string().trim(),
          staffCount: z.string().trim(),
        })
        .superRefine((site, context) => {
          if (
            site.scope === "building_with_units" &&
            (requireDetails || site.coveredUnitCount) &&
            !numberField(site.coveredUnitCount, 0)
          )
            context.addIssue({
              code: "custom",
              path: ["coveredUnitCount"],
              message: t("sites.coveredUnitsInvalid"),
            });
          if (
            site.scope === "business" &&
            (requireDetails || site.staffCount) &&
            !numberField(site.staffCount, 1)
          )
            context.addIssue({
              code: "custom",
              path: ["staffCount"],
              message: t("sites.staffInvalid"),
            });
        })
        .transform(({ city, coveredUnitCount, staffCount, ...site }) => ({
          ...site,
          city:
            cities.find(({ nameEn, nameSq }) =>
              [nameEn, nameSq].some(
                (name) =>
                  normalizeAddressPart(name) === normalizeAddressPart(city),
              ),
            )?.nameEn ?? city,
          ...(site.scope === "building_with_units" &&
            coveredUnitCount && {
              coveredUnitCount: Number(coveredUnitCount),
            }),
          ...(site.scope === "business" &&
            staffCount && { staffCount: Number(staffCount) }),
        })),
    )
    .min(1)
    .superRefine((sites, context) => {
      const addresses = new Set<string>();
      sites.forEach((site, index) => {
        const key = siteAddressKey(site);
        if (addresses.has(key))
          context.addIssue({
            code: "custom",
            path: [index, "address"],
            message: t("sites.duplicate"),
          });
        addresses.add(key);
      });
    });

export const allowedExtras = (
  plan: Plan,
  scope: PropertyScope,
  segmentCode: string,
) => {
  const managed = plan.maintenanceMode === "managed";
  const building = scope === "common_areas" || scope === "building_with_units";
  const addOns = plan.addOns.filter(
    ({ segmentCodes }) =>
      !segmentCodes.length || segmentCodes.includes(segmentCode),
  );
  return {
    elevatorCoordination:
      managed && building && addOns.some(({ code }) => code === "elevator"),
    heating: managed && addOns.some(({ code }) => code === "heating"),
    extraAcUnits: managed && plan.code === "plus",
    urgent: managed,
    roundTheClock:
      managed &&
      plan.code === "plus" &&
      addOns.some(({ extendsHours24x7 }) => extendsHours24x7),
  };
};

type QuoteExtras = {
  elevatorCoordination?: boolean;
  heating?: boolean;
  extraAcUnits?: number;
  urgent?: boolean;
  roundTheClock?: boolean;
};

export const selectedExtras = (
  allowed: ReturnType<typeof allowedExtras>,
  site: RegistrationSiteValues,
): QuoteExtras | null => {
  const extraAcUnits = site.extraAcUnits.trim();
  if (allowed.extraAcUnits && extraAcUnits && !numberField(extraAcUnits, 0))
    return null;
  return {
    ...(allowed.elevatorCoordination &&
      site.elevatorCoordination && {
        elevatorCoordination: true,
      }),
    ...(allowed.heating && site.heating && { heating: true }),
    ...(allowed.extraAcUnits &&
      Number(extraAcUnits) > 0 && {
        extraAcUnits: Number(extraAcUnits),
      }),
    ...(allowed.urgent && site.urgency === "urgent" && { urgent: true }),
    ...(allowed.roundTheClock &&
      site.urgency === "roundTheClock" && { roundTheClock: true }),
  };
};

export type QuoteInput = {
  planVersionId: string;
  buyerEmail: string;
  segmentCode: string;
  sites: (Omit<RegistrationSiteInput, "name"> & {
    coveredUnitCount?: number;
    staffCount?: number;
    extras?: QuoteExtras;
  })[];
};

const quoteExtraCode = z.enum([
  "elevator_coordination",
  "heating",
  "extra_ac",
  "urgent",
  "round_the_clock",
]);

const cents = z.int().nonnegative();

export const quotePricingSchema = z.object({
  monthlyTotalCents: cents,
  annualTotalCents: cents,
  snapshot: z.object({
    currency: z.literal("EUR"),
    planName: z.string(),
    basePriceCents: cents,
    sites: z.array(
      z.object({
        city: z.string(),
        address: z.string(),
        scope: registrationScope,
        coveredUnitCount: cents.optional(),
        staffCount: z.int().positive().optional(),
        planPriceCents: cents,
        siteSurchargeCents: cents,
        extras: z.array(
          z.object({
            code: quoteExtraCode,
            quantity: z.int().positive(),
            unitPriceCents: cents,
          }),
        ),
        monthlyTotalCents: cents,
      }),
    ),
  }),
});

export const quoteSchema = quotePricingSchema.extend({
  id: z.uuid(),
  planVersionId: z.uuid(),
  expiresAt: z.iso.datetime({ offset: true }),
});

export type RegistrationQuote = z.output<typeof quoteSchema>;
