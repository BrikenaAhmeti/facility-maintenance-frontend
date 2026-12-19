import type { TFunction } from "i18next";
import { z } from "zod";
import { invitationRecipientSchema } from "@/features/auth/auth-schemas";
import { billingDate, billingToday } from "@/features/billing/billing-model";
import type {
  Client,
  ClientDetails,
  CreateClient,
} from "@/features/clients/client-model";
import {
  billingPeriod,
  clientTypes,
  maintenanceModes,
} from "@/features/registration/registration-model";

export const clientFormValues = (client?: Client) => {
  return {
    name: client?.name ?? "",
    type: client?.type ?? "",
    businessNumber: client?.businessNumber ?? "",
    buildingName: client?.buildingName ?? "",
    unitCount: String(client?.unitCount ?? ""),
    maintenanceMode: client?.maintenanceMode ?? "managed",
  };
};

export const clientBillingDefaults = {
  paymentSetup: "quote",
  quoteId: "",
  billingPeriod: "monthly",
  validThrough: "",
  grantReason: "",
};

type Details = Omit<
  ReturnType<typeof clientFormValues>,
  "type" | "maintenanceMode"
> &
  Pick<Client, "type">;

const detailsBody = (
  { name, type, businessNumber, buildingName, unitCount }: Details,
  client?: Client,
): ClientDetails => {
  const original = clientFormValues(client);
  return {
    name,
    type,
    ...(type === "business" &&
      businessNumber !== original.businessNumber && { businessNumber }),
    ...(type === "building" &&
      buildingName !== original.buildingName && { buildingName }),
    ...(type === "building" &&
      unitCount !== original.unitCount && { unitCount: Number(unitCount) }),
  };
};

export const clientFormSchema = (
  t: TFunction<"management">,
  registration: TFunction<"registration">,
  auth: TFunction<"auth">,
  billing: TFunction<"billing">,
  client?: Client,
) => {
  const original = clientFormValues(client);
  const details = z.object({
    name: z
      .string()
      .trim()
      .refine(
        (name) => name.length > 0 && Array.from(name).length <= 120,
        t("validation.name"),
      ),
    type: z.enum(clientTypes, registration("validation.clientType")),
    businessNumber: z.string().trim(),
    buildingName: z.string().trim(),
    unitCount: z.string().trim(),
  });
  const validateDetails = (values: Details, ctx: z.RefinementCtx) => {
    const { type, businessNumber, buildingName, unitCount } = values;
    if (
      type === "business" &&
      (type !== original.type || businessNumber !== original.businessNumber)
    ) {
      if (!businessNumber || Array.from(businessNumber).length > 64) {
        ctx.addIssue({
          code: "custom",
          path: ["businessNumber"],
          message: registration("validation.companyNumber"),
        });
      }
    }
    if (
      type === "building" &&
      (type !== original.type ||
        buildingName !== original.buildingName ||
        unitCount !== original.unitCount)
    ) {
      if (!buildingName || Array.from(buildingName).length > 120) {
        ctx.addIssue({
          code: "custom",
          path: ["buildingName"],
          message: registration("validation.buildingName"),
        });
      }
      if (
        !/^\d+$/.test(unitCount) ||
        Number(unitCount) < 1 ||
        Number(unitCount) > 2_147_483_647
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["unitCount"],
          message: registration("validation.unitCount"),
        });
      }
    }
  };
  if (client)
    return details.superRefine(validateDetails).transform((values) => ({
      type: "details" as const,
      id: client.id,
      body: detailsBody(values, client),
    }));

  return details
    .extend(invitationRecipientSchema(auth).shape)
    .extend({
      maintenanceMode: z.enum(
        maintenanceModes,
        registration("validation.maintenanceMode"),
      ),
      paymentSetup: z.enum(["quote", "grant"]),
      quoteId: z.string().trim(),
      billingPeriod,
      validThrough: z.string(),
      grantReason: z.string().trim(),
    })
    .superRefine(validateDetails)
    .superRefine(
      ({ paymentSetup, quoteId, validThrough, grantReason }, ctx) => {
        if (paymentSetup === "quote") {
          if (!z.uuid().safeParse(quoteId).success) {
            ctx.addIssue({
              code: "custom",
              path: ["quoteId"],
              message: billing("validation.quote"),
            });
          }
          return;
        }
        if (
          !billingDate.safeParse(validThrough).success ||
          validThrough < billingToday()
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["validThrough"],
            message: billing("validation.grantDate"),
          });
        }
        if (!grantReason || Array.from(grantReason).length > 1000) {
          ctx.addIssue({
            code: "custom",
            path: ["grantReason"],
            message: billing("validation.reason"),
          });
        }
      },
    )
    .transform(
      ({
        fullName,
        email,
        phone,
        language,
        maintenanceMode,
        paymentSetup,
        quoteId,
        billingPeriod,
        validThrough,
        grantReason,
        ...values
      }) => {
        const terms =
          paymentSetup === "quote"
            ? { quoteId, billingPeriod }
            : { grant: { validThrough, reason: grantReason } };
        return {
          type: "create" as const,
          body: {
            ...detailsBody(values),
            maintenanceMode,
            admin: { fullName, email, phone, language },
            ...terms,
          } satisfies CreateClient,
        };
      },
    );
};

export const clientSearchSchema = (t: TFunction<"management">) => {
  return z.object({
    search: z.string().trim().max(254, t("validation.search")),
  });
};
