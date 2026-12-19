import { z } from "zod";
import { useAuthAction } from "@/features/auth/api/use-auth-action";
import { ApiError, identityApi, parseApiResponse } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import type {
  registrationContactSchema,
  RegistrationSetup,
} from "../registration-forms";
import {
  registrationReceiptSchema,
  type BillingPeriod,
} from "../registration-model";
import { registrationVerificationSchema } from "../checkout-model";
import type { RegistrationSiteInput } from "../registration-quote";

type RegistrationInput = RegistrationSetup &
  z.output<ReturnType<typeof registrationContactSchema>> & {
    sites: RegistrationSiteInput[];
  } & (
    | { quoteId: string; billingPeriod: BillingPeriod }
    | { quoteId?: never; billingPeriod?: never }
  );
type VerificationAction = { code: string } | { resend: true };

const post = (path: string, body?: object) => {
  return identityApi(path, {
    method: "POST",
    auth: false,
    ...(body && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
};

export const useRegistrationSubmission = () => {
  return useAuthAction(async (registration: RegistrationInput) => {
    const receipt = registrationReceiptSchema.safeParse(
      await post("registration-requests", registration),
    );
    if (!receipt.success) {
      throw new ApiError(
        201,
        "INVALID_RESPONSE",
        i18n.t("api.invalidResponse"),
      );
    }
    return receipt.data;
  });
};

export const useRegistrationVerification = (requestId: string) => {
  return useAuthAction(async (action: VerificationAction) => {
    const path = "registration-requests/" + requestId;
    if ("resend" in action) {
      await post(path + "/resend-code");
      return;
    }

    const verified = parseApiResponse(
      registrationVerificationSchema,
      await post(path + "/verify", action),
    );
    if (verified.id !== requestId)
      throw new ApiError(
        200,
        "INVALID_RESPONSE",
        i18n.t("api.invalidResponse"),
      );
    return verified;
  });
};
