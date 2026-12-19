import { useState } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { ConfirmDialog } from "@/components/molecules/confirm-dialog";
import { FormField } from "@/components/molecules/form-field";
import {
  useCashPreview,
  useRecordCash,
} from "@/features/billing/api/use-billing";
import { billingErrorMessage } from "@/features/billing/billing-errors";
import {
  billingDate,
  billingToday,
  formatBillingDate,
  type CashPayment,
  type Subscription,
} from "@/features/billing/billing-model";
import { euro } from "@/features/plans/plan-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

export const CashPaymentForm = ({
  subscriptionId,
  billingPeriod,
}: {
  subscriptionId: string;
  billingPeriod?: Subscription["billingPeriod"];
}) => {
  const { t, i18n } = useTranslation("billing");
  const showToast = useToast();
  const preview = useCashPreview(subscriptionId);
  const record = useRecordCash(subscriptionId);
  const [confirmation, setConfirmation] = useState<CashPayment>();
  const annual = (billingPeriod ?? preview.data?.billingPeriod) === "annual";
  const terms = useFormValidation(
    z.object({
      periods: z
        .string()
        .regex(/^(?:[1-9]|1[012])$/, t("validation.periods"))
        .transform(Number)
        .refine(
          (periods) => !annual || periods === 1,
          t("errors.annualPeriods"),
        ),
      collectedOn: billingDate.refine(
        (date) => date <= billingToday(),
        t("validation.date"),
      ),
    }),
    { periods: "1", collectedOn: billingToday() },
  );
  const reference = useFormValidation(
    z.object({
      reference: z
        .string()
        .trim()
        .min(1, t("validation.reference"))
        .max(120, t("validation.reference")),
    }),
    { reference: "" },
  );
  const quote =
    preview.data &&
    preview.data.periods === Number(terms.values.periods) &&
    preview.data.collectedOn === terms.values.collectedOn
      ? preview.data
      : undefined;
  const referenceRejected =
    record.error instanceof ApiError &&
    record.error.code === "CASH_REFERENCE_IN_USE";
  const duplicate =
    referenceRejected &&
    record.variables?.reference === reference.values.reference.trim();
  const busy = preview.isPending || record.isPending;
  const collectedOn = terms.field("collectedOn");
  const referenceField = reference.field("reference");

  return (
    <section className="space-y-4 rounded-lg border border-brand-border bg-brand-surface p-4">
      <h2 className="font-semibold">{t("cash")}</h2>
      <form
        className="grid items-start gap-3 sm:grid-cols-2"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const values = terms.validate();
          if (!values.success || busy) return;
          record.reset();
          preview.mutate(values.data);
        }}
      >
        <FormField
          {...terms.field("periods")}
          label={t("periods")}
          type="number"
          min={1}
          max={annual ? 1 : 12}
          disabled={busy || annual}
          required
        />
        <FormField
          {...collectedOn}
          label={t("collectedOn")}
          type="date"
          max={billingToday()}
          disabled={busy}
          required
        />
        <Button
          type="submit"
          variant="secondary"
          loading={preview.isPending}
          disabled={busy}
          className="justify-self-start"
        >
          {t("preview")}
        </Button>
      </form>
      {preview.error ? (
        <p role="alert" className="text-sm text-red-700">
          {billingErrorMessage(t, preview.error, "errors.preview")}
        </p>
      ) : null}
      {quote && (
        <form
          className="grid gap-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const values = reference.validate();
            if (!values.success || busy || duplicate) return;
            setConfirmation({
              periods: quote.periods,
              collectedOn: quote.collectedOn,
              startsOn: quote.startsOn,
              amountCents: quote.amountCents,
              reference: values.data.reference,
            });
          }}
        >
          <dl className="grid gap-3 rounded-md bg-brand-ground/50 p-3 text-sm sm:grid-cols-3">
            <div>
              <dt>{t("startsOn")}</dt>
              <dd>
                {formatBillingDate(quote.startsOn, i18n.resolvedLanguage)}
              </dd>
            </div>
            <div>
              <dt>{t("paidThrough")}</dt>
              <dd>
                {formatBillingDate(quote.paidThrough, i18n.resolvedLanguage)}
              </dd>
            </div>
            <div>
              <dt>{t("total")}</dt>
              <dd className="font-semibold">
                {euro(quote.amountCents, i18n.resolvedLanguage)}
              </dd>
            </div>
          </dl>
          <FormField
            {...referenceField}
            label={t("reference")}
            error={
              duplicate ? t("errors.duplicateReference") : referenceField.error
            }
            disabled={busy}
            required
          />
          <Button
            type="submit"
            disabled={busy || duplicate}
            className="justify-self-start"
          >
            {t("record")}
          </Button>
        </form>
      )}
      {record.error && !referenceRejected ? (
        <p role="alert" className="text-sm text-red-700">
          {billingErrorMessage(t, record.error, "errors.record")}
        </p>
      ) : null}
      {record.isSuccess && record.data && (
        <p role="status" className="text-sm text-brand-deep">
          {t("recorded")} {t("paidThrough")}{" "}
          {formatBillingDate(record.data.paidThrough, i18n.resolvedLanguage)}
        </p>
      )}
      {confirmation && (
        <ConfirmDialog
          open
          title={t("record")}
          description={t("recordQuestion", {
            amount: euro(confirmation.amountCents, i18n.resolvedLanguage),
            reference: confirmation.reference,
          })}
          confirmLabel={t("record")}
          pending={record.isPending}
          onCancel={() => setConfirmation(undefined)}
          onConfirm={() => {
            if (record.isPending) return;
            record.mutate(confirmation, {
              onSuccess: () => {
                setConfirmation(undefined);
                reference.reset({ reference: "" });
                preview.reset();
                showToast({ message: t("recorded"), tone: "success" });
              },
              onError: (error) => {
                setConfirmation(undefined);
                if (
                  error instanceof ApiError &&
                  [
                    "CASH_TERM_CHANGED",
                    "CASH_AMOUNT_MISMATCH",
                    "RECORD_CASH_REQUIRED",
                  ].includes(error.code)
                )
                  preview.reset();
              },
            });
          }}
        />
      )}
    </section>
  );
};
