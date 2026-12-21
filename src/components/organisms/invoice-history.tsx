import { useState } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { Dialog } from "@/components/molecules/dialog";
import { FormField } from "@/components/molecules/form-field";
import { LoadError } from "@/components/molecules/load-error";
import { StatusBadge } from "@/components/molecules/status-badge";
import { TestPaymentOptions } from "@/components/molecules/test-payment-options";
import { TextareaField } from "@/components/molecules/textarea-field";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/organisms/data-table";
import {
  useBillingPayment,
  useCashCorrection,
  useInvoice,
  useInvoices,
  useReceiptDownload,
} from "@/features/billing/api/use-billing";
import { billingErrorMessage } from "@/features/billing/billing-errors";
import {
  formatBillingDate,
  type Invoice,
} from "@/features/billing/billing-model";
import { euro } from "@/features/plans/plan-model";
import type { TestPaymentOutcome } from "@/features/registration/checkout-model";
import { useFormValidation } from "@/lib/use-form-validation";

const signedCents = (amount: string) => {
  const sign = amount.startsWith("-") ? -1 : 1;
  const [whole, fraction = ""] = amount.replace(/^[+-]/, "").split(/[.,]/);
  return sign * (Number(whole) * 100 + Number(fraction.padEnd(2, "0")));
};

const CorrectionForm = ({ invoiceId }: { invoiceId: string }) => {
  const { t } = useTranslation("billing");
  const showToast = useToast();
  const save = useCashCorrection(invoiceId);
  const form = useFormValidation(
    z.object({
      deltaCents: z
        .string()
        .trim()
        .regex(/^[+-]?\d+(?:[.,]\d{1,2})?$/, t("validation.adjustment"))
        .transform(signedCents)
        .refine(
          (cents) => cents !== 0 && Math.abs(cents) <= 2_147_483_647,
          t("validation.adjustment"),
        ),
      reason: z
        .string()
        .trim()
        .min(1, t("validation.reason"))
        .max(1000, t("validation.reason")),
    }),
    { deltaCents: "", reason: "" },
  );

  return (
    <form
      className="grid gap-3 border-t border-brand-border pt-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const values = form.validate();
        if (!values.success || save.isPending) return;
        save.mutate(values.data, {
          onSuccess: () => {
            form.reset({ deltaCents: "", reason: "" });
            showToast({ message: t("correctionSaved"), tone: "success" });
          },
        });
      }}
    >
      <FormField
        {...form.field("deltaCents")}
        label={t("adjustment")}
        inputMode="decimal"
        required
      />
      <TextareaField {...form.field("reason")} label={t("reason")} required />
      {save.error ? (
        <p role="alert" className="text-sm text-red-700">
          {billingErrorMessage(t, save.error, "errors.correction")}
        </p>
      ) : null}
      <Button
        type="submit"
        size="sm"
        loading={save.isPending}
        className="justify-self-start"
      >
        {t("correct")}
      </Button>
    </form>
  );
};

const InvoiceDialog = ({
  id,
  admin,
  canRetry,
  onClose,
}: {
  id: string;
  admin: boolean;
  canRetry: boolean;
  onClose: () => void;
}) => {
  const { t, i18n } = useTranslation("billing");
  const { t: common } = useTranslation("common");
  const showToast = useToast();
  const invoice = useInvoice(id);
  const download = useReceiptDownload();
  const payment = useBillingPayment();
  const data = invoice.data;
  const money = (cents: number) => euro(cents, i18n.resolvedLanguage);
  const date = (day: string) => formatBillingDate(day, i18n.resolvedLanguage);
  const retry = (testOutcome?: TestPaymentOutcome) => {
    if (payment.isPending) return;
    payment.mutate(
      { invoiceId: id, testOutcome },
      {
        onSuccess: (paid) => {
          if (paid.status === "paid")
            showToast({ message: t("recovery.paid"), tone: "success" });
          else if (!testOutcome)
            showToast({ message: t("attemptReady"), tone: "success" });
        },
      },
    );
  };

  return (
    <Dialog
      open
      title={
        data ? t("invoiceNumber", { number: data.sequence }) : t("invoice")
      }
      onClose={onClose}
    >
      {invoice.isPending ? (
        <p role="status" className="flex items-center gap-2">
          <Spinner /> {common("table.loading")}
        </p>
      ) : invoice.isError ? (
        <LoadError
          message={t("errors.load")}
          onRetry={() => void invoice.refetch()}
        />
      ) : (
        data && (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-lg font-semibold">{money(data.totalCents)}</p>
              <StatusBadge
                tone={data.status === "paid" ? "success" : "neutral"}
              >
                {t(`status.${data.status}`)}
              </StatusBadge>
            </div>
            {data.paidThrough && (
              <p className="text-sm">
                {t("paidThrough")} {date(data.paidThrough)}
              </p>
            )}
            {data.lines.length > 0 && (
              <section className="space-y-2">
                <h3 className="font-semibold">{t("lineItems")}</h3>
                <dl className="grid gap-2 text-sm">
                  {data.lines.map(
                    ({ position, code, quantity, unitPriceCents }) => (
                      <div
                        key={position}
                        className="flex justify-between gap-2"
                      >
                        <dt>{t(`lines.${code}`)}</dt>
                        <dd>{money(quantity * unitPriceCents)}</dd>
                      </div>
                    ),
                  )}
                </dl>
              </section>
            )}
            {data.cash && (
              <dl className="grid gap-2 rounded-md border border-brand-border p-3 text-sm">
                <div>
                  <dt className="font-medium">{t("reference")}</dt>
                  <dd className="wrap-anywhere">{data.cash.reference}</dd>
                </div>
                <div>
                  <dt className="font-medium">{t("collectedOn")}</dt>
                  <dd>{date(data.cash.collectedOn)}</dd>
                </div>
              </dl>
            )}
            {data.corrections.length > 0 && (
              <section className="space-y-2">
                <h3 className="font-semibold">{t("corrections")}</h3>
                <ul className="grid gap-2 text-sm">
                  {data.corrections.map(
                    ({ id, deltaCents, reason, recordedAt }) => (
                      <li
                        key={id}
                        className="border-l-2 border-brand-border pl-3"
                      >
                        <p className="font-medium">
                          {money(deltaCents)} · {date(recordedAt)}
                        </p>
                        <p className="wrap-anywhere">{reason}</p>
                      </li>
                    ),
                  )}
                </ul>
              </section>
            )}
            {admin && data.cash && <CorrectionForm invoiceId={id} />}
            {data.receipt && (
              <Button
                size="sm"
                variant="secondary"
                className="justify-self-start"
                loading={download.isPending}
                onClick={() => {
                  if (data.receipt)
                    download.mutate({
                      invoiceId: id,
                      receiptId: data.receipt.id,
                    });
                }}
              >
                {t("receipt")}
              </Button>
            )}
            {download.error ? (
              <p role="alert" className="text-sm text-red-700">
                {t("errors.receipt")}
              </p>
            ) : null}
            {(canRetry || (!admin && data.kind === "work_order")) &&
              data.status === "pending" && (
                <>
                  {data.paymentAttempt?.status === "failed" && (
                    <p role="status" className="text-sm text-red-700">
                      {t("declined")}
                    </p>
                  )}
                  {data.paymentAttempt?.status === "cancelled" && (
                    <p role="status" className="text-sm text-red-700">
                      {t("paymentCancelled")}
                    </p>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    className="justify-self-start"
                    loading={payment.isPending}
                    onClick={() => retry()}
                  >
                    {t("retry")}
                  </Button>
                  <TestPaymentOptions
                    disabled={payment.isPending}
                    onChoose={retry}
                  />
                  {payment.error ? (
                    <p role="alert" className="text-sm text-red-700">
                      {billingErrorMessage(t, payment.error, "errors.payment")}
                    </p>
                  ) : null}
                </>
              )}
          </div>
        )
      )}
    </Dialog>
  );
};

export const InvoiceHistory = ({
  subscriptionId,
  admin,
  canRetry,
}: {
  subscriptionId: string;
  admin: boolean;
  canRetry: boolean;
}) => {
  const { t, i18n } = useTranslation("billing");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string>();
  const history = useInvoices({ subscriptionId }, page);
  const columns: DataTableColumn<Invoice>[] = [
    {
      id: "invoice",
      header: t("invoice"),
      cell: ({ sequence }) => t("invoiceNumber", { number: sequence }),
    },
    {
      id: "issued",
      header: t("issued"),
      cell: ({ createdAt }) =>
        formatBillingDate(createdAt, i18n.resolvedLanguage),
    },
    {
      id: "status",
      header: t("billingPeriod"),
      cell: ({ billingPeriod, kind }) =>
        t(
          kind === "work_order" || kind === "plan_change"
            ? "changes.oneTime"
            : billingPeriod,
        ),
    },
    {
      id: "amount",
      header: t("total"),
      cell: ({ totalCents }) => euro(totalCents, i18n.resolvedLanguage),
    },
    {
      id: "payment",
      header: t("paymentStatus"),
      cell: ({ status }) => (
        <StatusBadge tone={status === "paid" ? "success" : "neutral"}>
          {t(`status.${status}`)}
        </StatusBadge>
      ),
    },
    {
      id: "open",
      header: <span className="sr-only">{t("viewInvoice")}</span>,
      cell: ({ id, sequence }) => (
        <Button
          size="sm"
          variant="secondary"
          aria-label={t("viewInvoiceNumber", { number: sequence })}
          onClick={() => setSelected(id)}
        >
          {t("viewInvoice")}
        </Button>
      ),
    },
  ];
  return (
    <section className="space-y-3">
      <h2 className="font-semibold">{t("invoices")}</h2>
      {history.isError ? (
        <LoadError
          message={t("errors.load")}
          onRetry={() => void history.refetch()}
        />
      ) : (
        <DataTable
          caption={t("invoices")}
          columns={columns}
          rows={history.data?.data ?? []}
          getRowKey={({ id }) => id}
          loading={history.isPending}
          emptyMessage={t("noInvoices")}
          pagination={
            history.data && {
              page,
              totalPages: history.data.meta.totalPages,
              onPageChange: setPage,
            }
          }
        />
      )}
      {selected && (
        <InvoiceDialog
          key={selected}
          id={selected}
          admin={admin}
          canRetry={canRetry}
          onClose={() => setSelected(undefined)}
        />
      )}
    </section>
  );
};
