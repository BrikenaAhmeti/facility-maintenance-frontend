import type { ParseKeys, TFunction } from "i18next";
import { ApiError } from "@/lib/api-client";

const errorKeys = {
  AUTH_INVALID_CREDENTIALS: "errors.invalidCredentials",
  AUTH_USER_INACTIVE: "errors.inactive",
  AUTH_ORGANIZATION_SUSPENDED: "errors.suspended",
  AUTH_LOCKED: "errors.locked",
  AUTH_RATE_LIMITED: "errors.rateLimited",
  AUTH_INVALID_INVITATION: "errors.invalidInvitation",
  AUTH_INVALID_RESET_CODE: "errors.invalidResetCode",
  AUTH_INVALID_PASSWORD: "errors.invalidPassword",
  NETWORK_ERROR: "errors.network",
} as const satisfies Record<string, ParseKeys<"auth">>;

export const authErrorMessage = (
  t: TFunction<"auth">,
  error: unknown,
  fallback: ParseKeys<"auth">,
) => {
  if (error instanceof ApiError && Object.hasOwn(errorKeys, error.code)) {
    return t(errorKeys[error.code as keyof typeof errorKeys]);
  }
  if (error instanceof ApiError && error.statusCode === 429) {
    return t("errors.rateLimited");
  }
  return t(fallback);
};
