import type { ParseKeys, TFunction } from "i18next";
import { ApiError } from "@/lib/api-client";

const errors = new Map<string, ParseKeys<"billing">>([
  ["CASH_REFERENCE_IN_USE", "errors.duplicateReference"],
  ["CASH_TERM_CHANGED", "errors.previewChanged"],
  ["CASH_AMOUNT_MISMATCH", "errors.previewChanged"],
  ["RECORD_CASH_REQUIRED", "errors.cashPermission"],
  ["INVALID_BILLING_PERIODS", "errors.annualPeriods"],
  ["CASH_DATE_IN_FUTURE", "errors.futureDate"],
  ["CASH_CORRECTION_OUT_OF_RANGE", "errors.correctionAmount"],
  ["RENEWAL_RECOVERY_INVALID", "recovery.invalid"],
]);

export const billingErrorMessage = (
  t: TFunction<"billing">,
  error: unknown,
  fallback: ParseKeys<"billing">,
) => t((error instanceof ApiError && errors.get(error.code)) || fallback);
