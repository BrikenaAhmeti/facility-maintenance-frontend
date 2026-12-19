import type { ParseKeys } from "i18next";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { Dialog } from "@/components/molecules/dialog";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { RegistrationStatusBadge } from "@/components/molecules/registration-status-badge";
import {
  useRegistrationDetail,
  useReviewRegistration,
} from "@/features/registration/api/use-registration-review";
import {
  approvalSchema,
  rejectionSchema,
} from "@/features/registration/registration-forms";
import {
  billingPeriod,
  formatRegistrationDate,
  type Registration,
} from "@/features/registration/registration-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

const reviewErrors = new Map<string, ParseKeys<"registration">>([
  ["REGISTRATION_NOT_PENDING", "errors.alreadyReviewed"],
  ["REGISTRATION_QUOTE_REQUIRED", "review.quoteRequired"],
  ["QUOTE_NOT_FOUND", "review.quoteNotFound"],
  ["QUOTE_EXPIRED", "review.quoteExpired"],
  ["QUOTE_ALREADY_USED", "review.quoteUsed"],
  ["QUOTE_SITES_MISMATCH", "quote.sitesMismatch"],
  ["REGISTRATION_QUOTE_NOT_PAYABLE", "review.quoteNotPayable"],
]);

const Details = ({ registration }: { registration: Registration }) => {
  const { t, i18n } = useTranslation("registration");
  const rows = [
    { label: t("details.organization"), value: registration.organizationName },
    {
      label: t("clientType"),
      value: t(`clientTypes.${registration.organizationType}.label`),
    },
    {
      label: t("maintenanceMode"),
      value: t(`maintenanceModes.${registration.maintenanceMode}.label`),
    },
    { label: t("fullName"), value: registration.fullName },
    { label: t("email"), value: registration.email },
    { label: t("phone"), value: registration.phone },
    { label: t("companyNumber"), value: registration.businessNumber },
    { label: t("buildingName"), value: registration.buildingName },
    { label: t("unitCount"), value: registration.unitCount },
    {
      label: t("review.status"),
      value: <RegistrationStatusBadge status={registration.status} />,
    },
    {
      label: t("details.received"),
      value: formatRegistrationDate(
        registration.createdAt,
        i18n.resolvedLanguage,
      ),
    },
    {
      label: t("details.reviewed"),
      value:
        registration.reviewedAt &&
        formatRegistrationDate(registration.reviewedAt, i18n.resolvedLanguage),
    },
    { label: t("review.reason"), value: registration.reason },
    {
      label: t("sites.title"),
      value: registration.sites?.length ? (
        <ul className="grid gap-2">
          {registration.sites.map(({ ref, name, city, address, scope }) => (
            <li key={ref}>
              <span className="font-medium">{name}</span>
              <div>{t("quote.addressLine", { address, city })}</div>
              <div className="text-slate-600">{t(`sites.scopes.${scope}`)}</div>
            </li>
          ))}
        </ul>
      ) : null,
    },
  ];

  return (
    <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      {rows.map(({ label, value }) =>
        value == null ? null : (
          <div key={label} className="grid gap-1 sm:contents">
            <dt className="font-medium text-slate-700">{label}</dt>
            <dd className="min-w-0 whitespace-pre-wrap break-words text-slate-950">
              {value}
            </dd>
          </div>
        ),
      )}
    </dl>
  );
};

export const RegistrationReviewDrawer = ({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) => {
  const { t } = useTranslation("registration");
  const showToast = useToast();
  const detail = useRegistrationDetail(id);
  const review = useReviewRegistration(id);
  const [rejecting, setRejecting] = useState(false);
  const { field, validate } = useFormValidation(rejectionSchema(t), {
    reason: "",
  });
  const approval = useFormValidation(approvalSchema(t), {
    quoteId: "",
    billingPeriod: "",
  });
  const decisionError =
    review.error instanceof ApiError ? review.error.code : undefined;
  const deciding = useRef(false);
  const reasonId = useId();
  const { error: reasonError, ...reason } = field("reason");

  const decide = async (input: Parameters<typeof review.mutateAsync>[0]) => {
    if (deciding.current) return;
    deciding.current = true;
    try {
      await review.mutateAsync(input);
      onClose();
      showToast({
        message: t(
          input.decision === "approve" ? "review.approved" : "review.rejected",
        ),
        tone: "success",
      });
    } catch {
      return;
    } finally {
      deciding.current = false;
    }
  };

  return (
    <Dialog
      open
      placement="right"
      title={t("details.title")}
      dismissible={!review.isPending}
      onClose={onClose}
    >
      {detail.isPending ? (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-slate-600"
        >
          <Spinner /> {t("review.loading")}
        </p>
      ) : detail.isError ? (
        <div className="grid justify-items-start gap-3">
          <p role="alert" className="text-sm text-red-700">
            {t("errors.loadDetails")}
          </p>
          <Button variant="secondary" onClick={() => void detail.refetch()}>
            {t("retry")}
          </Button>
        </div>
      ) : (
        <Details registration={detail.data} />
      )}
      {review.error ? (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {t(reviewErrors.get(decisionError ?? "") ?? "errors.review")}
        </p>
      ) : null}
      {detail.data?.status === "pending" && !detail.isError ? (
        <div className="mt-6 border-t border-slate-200 pt-4">
          {rejecting ? (
            <form
              className="grid gap-3"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                const form = validate();
                if (form.success)
                  void decide({ decision: "reject", reason: form.data.reason });
              }}
            >
              <label htmlFor={reasonId} className="text-sm font-medium">
                {t("review.reason")}
              </label>
              <textarea
                {...reason}
                id={reasonId}
                rows={4}
                required
                disabled={review.isPending}
                aria-invalid={Boolean(reasonError)}
                aria-describedby={reasonError ? reasonId + "-error" : undefined}
                className="rounded-lg border border-slate-500 px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-blue-700"
              />
              {reasonError ? (
                <p id={reasonId + "-error"} className="text-sm text-red-700">
                  {reasonError}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="danger"
                  type="submit"
                  loading={review.isPending}
                >
                  {t("review.reject")}
                </Button>
                <Button
                  variant="secondary"
                  disabled={review.isPending}
                  onClick={() => setRejecting(false)}
                >
                  {t("review.cancel")}
                </Button>
              </div>
            </form>
          ) : (
            <form
              className="grid gap-3"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                const result = approval.validate();
                if (result.success)
                  void decide({ decision: "approve", ...result.data });
              }}
            >
              <FormField
                {...approval.field("quoteId")}
                label={t("review.quoteId")}
                disabled={review.isPending}
              />
              <p className="text-sm text-slate-600">
                {t("review.quoteInstructions")}
              </p>
              <SelectField
                {...approval.field("billingPeriod")}
                label={t("quote.billingPeriod")}
                disabled={review.isPending}
              >
                <option value="">{t("review.keepBillingPeriod")}</option>
                {billingPeriod.options.map((period) => (
                  <option key={period} value={period}>
                    {t(`quote.${period}`)}
                  </option>
                ))}
              </SelectField>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" loading={review.isPending}>
                  {t("review.approve")}
                </Button>
                <Button
                  variant="danger"
                  disabled={review.isPending}
                  onClick={() => setRejecting(true)}
                >
                  {t("review.reject")}
                </Button>
              </div>
            </form>
          )}
        </div>
      ) : null}
    </Dialog>
  );
};
