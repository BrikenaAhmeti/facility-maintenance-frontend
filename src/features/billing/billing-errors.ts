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
  ["PLAN_USAGE_UNKNOWN", "changes.errors.usage"],
  ["PLAN_LIMIT_EXCEEDED", "changes.errors.limits"],
  ["PLAN_OPEN_WORK_ORDERS", "changes.errors.openJobs"],
  ["PLAN_CHANGE_STALE", "changes.errors.stale"],
  ["PLAN_CHANGE_QUOTE_EXPIRED", "changes.errors.expired"],
  ["PLAN_CHANGE_PENDING", "changes.errors.pending"],
  ["PLAN_CHANGE_UNAVAILABLE", "changes.errors.plan"],
  ["PLAN_CHANGE_NOT_ELIGIBLE", "changes.errors.plan"],
  ["PLAN_CHANGE_RENEWAL_NOT_DUE", "changes.errors.notDue"],
  ["QUOTE_DUPLICATE_ADDRESS", "changes.errors.address"],
  ["QUOTE_SITE_DETAILS_INVALID", "changes.errors.site"],
  ["QUOTE_EXTRA_INCOMPATIBLE", "changes.errors.extras"],
]);

export const billingErrorKey = (code?: string | null) =>
  code ? errors.get(code) : undefined;

export const billingErrorMessage = (
  t: TFunction<"billing">,
  error: unknown,
  fallback: ParseKeys<"billing">,
) => t((error instanceof ApiError && billingErrorKey(error.code)) || fallback);
