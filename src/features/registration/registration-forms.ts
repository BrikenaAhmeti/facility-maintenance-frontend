import type { TFunction } from "i18next";
import { z } from "zod";
import {
  billingPeriod,
  clientTypes,
  maintenanceModes,
  registrationId,
  type Registration,
} from "./registration-model";

export const registrationSetupSchema = (t: TFunction<"registration">) => {
  return z.object({
    organizationType: z.enum(clientTypes, t("validation.clientType")),
    maintenanceMode: z.enum(maintenanceModes, t("validation.maintenanceMode")),
  });
};

export type RegistrationSetup = z.output<
  ReturnType<typeof registrationSetupSchema>
>;

const validLength = (value: string, max: number) => {
  return value.length > 0 && Array.from(value).length <= max;
};

export const registrationEmailSchema = (t: TFunction<"registration">) =>
  z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email(t("validation.email")).max(254, t("validation.email")));

export const registrationContactSchema = (
  t: TFunction<"registration">,
  type: Registration["organizationType"],
) => {
  const business = type === "business";
  const building = type === "building";

  return z
    .object({
      fullName: z
        .string()
        .trim()
        .refine((value) => validLength(value, 120), t("validation.fullName")),
      email: registrationEmailSchema(t),
      phone: z
        .string()
        .trim()
        .refine(
          (value) => Array.from(value).length <= 32,
          t("validation.phone"),
        ),
      organizationName: z
        .string()
        .trim()
        .refine(
          (value) => !business || validLength(value, 120),
          t("validation.companyName"),
        ),
      businessNumber: z
        .string()
        .trim()
        .refine(
          (value) => !business || validLength(value, 64),
          t("validation.companyNumber"),
        ),
      buildingName: z
        .string()
        .trim()
        .refine(
          (value) => !building || validLength(value, 120),
          t("validation.buildingName"),
        ),
      unitCount: z
        .string()
        .trim()
        .refine(
          (value) =>
            !building ||
            (/^\d+$/.test(value) &&
              Number(value) >= 1 &&
              Number(value) <= 2_147_483_647),
          t("validation.unitCount"),
        ),
    })
    .transform(
      ({
        fullName,
        email,
        phone,
        organizationName,
        businessNumber,
        buildingName,
        unitCount,
      }) => ({
        fullName,
        email,
        phone: phone || null,
        ...(business && { organizationName, businessNumber }),
        ...(building && { buildingName, unitCount: Number(unitCount) }),
      }),
    );
};

export const verificationCodeSchema = (t: TFunction<"registration">) => {
  return z.object({
    code: z.string().regex(/^[0-9]{6}$/, t("validation.code")),
  });
};

export const rejectionSchema = (t: TFunction<"registration">) => {
  return z.object({
    reason: z
      .string()
      .trim()
      .refine((value) => validLength(value, 1000), t("validation.reason")),
  });
};

export const approvalSchema = (t: TFunction<"registration">) =>
  z.object({
    quoteId: z
      .string()
      .trim()
      .refine(
        (value) => !value || registrationId.safeParse(value).success,
        t("review.invalidQuoteId"),
      )
      .transform((value) => value || undefined),
    billingPeriod: z
      .literal("")
      .transform(() => undefined)
      .or(billingPeriod),
  });
