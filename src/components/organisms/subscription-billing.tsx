import { Link, Navigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { ConfirmDialog } from "@/components/molecules/confirm-dialog";
import { LoadError } from "@/components/molecules/load-error";
import { StatusBadge } from "@/components/molecules/status-badge";
import { CashPaymentForm } from "@/components/organisms/cash-payment-form";
import { InvoiceHistory } from "@/components/organisms/invoice-history";
import { SubscriptionChanges } from "@/components/organisms/subscription-changes";
import {
  useBillingPayment,
  useCancelSubscription,
  useInvoices,
  useSubscription,
} from "@/features/billing/api/use-billing";
import { billingErrorMessage } from "@/features/billing/billing-errors";
import {
  formatBillingDate,
  type Subscription,
} from "@/features/billing/billing-model";

const dayMs = 86_400_000;

const GraceNotice = ({ subscription }: { subscription: Subscription }) => {
  const { t, i18n } = useTranslation("billing");
  const [now, setNow] = useState(Date.now);
  const graceEnds = subscription.graceEndsAt
    ? Date.parse(subscription.graceEndsAt)
    : null;
  useEffect(() => {
    if (graceEnds === null || subscription.billingSuspendedAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [graceEnds, subscription.billingSuspendedAt]);

  if (
    !subscription.billingSuspendedAt &&
    (graceEnds === null || now < graceEnds - 10 * dayMs)
  )
    return null;
  const overdue =
    subscription.billingSuspendedAt || graceEnds === null || now >= graceEnds;
  return (
    <div
      role="status"
      className="space-y-2 rounded-lg border border-amber-500 bg-amber-50 p-4 text-sm text-amber-950"
    >
      <p>
        {overdue
          ? t("graceEnded")
          : t("graceWarning", {
              count: Math.ceil((graceEnds - now) / dayMs),
              date: formatBillingDate(
                subscription.graceEndsAt!,
                i18n.resolvedLanguage,
              ),
            })}
      </p>
      <Link
        to="/subscription-recovery"
        className="font-semibold underline underline-offset-4"
      >
        {t("recovery.title")}
      </Link>
    </div>
  );
};

export const SubscriptionBilling = ({
  id,
  admin = false,
  pendingClient = false,
}: {
  id: string;
  admin?: boolean;
  pendingClient?: boolean;
}) => {
  const { t, i18n } = useTranslation("billing");
  const { t: common } = useTranslation("common");
  const showToast = useToast();
  const subscription = useSubscription(id);
  const payment = useBillingPayment();
  const cancellation = useCancelSubscription(id);
  const [confirm, setConfirm] = useState(false);
  const [copied, setCopied] = useState(false);

  if (subscription.isPending) {
    return (
      <p role="status" className="flex items-center gap-2">
        <Spinner /> {common("table.loading")}
      </p>
    );
  }
  if (subscription.isError) {
    return (
      <LoadError
        message={t("errors.load")}
        onRetry={() => void subscription.refetch()}
      />
    );
  }
  const data = subscription.data;
  if (pendingClient && data.organizationId) {
    return (
      <Navigate
        to="/admin/clients/$id"
        params={{ id: data.organizationId }}
        replace
      />
    );
  }
  const date = (value: string) =>
    formatBillingDate(value, i18n.resolvedLanguage);
  const canPay = !data.cancelAt && data.status !== "cancelled";
  const renewalOn = data.renewalOn;
  return (
    <div className="space-y-5">
      <section className="space-y-4 rounded-lg border border-brand-border bg-brand-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">
            {t(admin ? "subscription" : "plan")}
          </h2>
          <StatusBadge tone={data.status === "active" ? "success" : "warning"}>
            {t(`status.${data.status}`)}
          </StatusBadge>
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="font-medium">{t("billingPeriod")}</dt>
            <dd>{t(data.billingPeriod)}</dd>
          </div>
          {data.paidThrough && (
            <div>
              <dt className="font-medium">{t("paidThrough")}</dt>
              <dd>{date(data.paidThrough)}</dd>
            </div>
          )}
          {renewalOn && (
            <div>
              <dt className="font-medium">{t("renewalDate")}</dt>
              <dd>{date(renewalOn)}</dd>
            </div>
          )}
        </dl>
        {data.cancelAt && (
          <p role="status" className="text-sm">
            {data.status === "cancelled"
              ? t("cancelled")
              : t("cancellationDate", { date: date(data.cancelAt) })}
          </p>
        )}
        {!admin && canPay && data.status === "active" && (
          <div className="flex flex-wrap gap-2">
            {renewalOn && (
              <Button
                size="sm"
                variant="secondary"
                loading={payment.isPending}
                onClick={() =>
                  payment.mutate(
                    { subscriptionId: id, renewalOn },
                    {
                      onSuccess: (invoice) =>
                        showToast({
                          message: t(
                            invoice.status === "paid"
                              ? "recovery.paid"
                              : "attemptReady",
                          ),
                          tone: "success",
                        }),
                    },
                  )
                }
              >
                {t("renew")}
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              disabled={payment.isPending}
              onClick={() => setConfirm(true)}
            >
              {t("cancel")}
            </Button>
          </div>
        )}
        {admin && canPay && (
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  new URL(
                    "/admin/clients/" + id + "?cash=true",
                    window.location.origin,
                  ).href,
                );
                setCopied(true);
              } catch {
                showToast({ message: t("errors.copy"), tone: "error" });
              }
            }}
          >
            {t(copied ? "linkCopied" : "copyCashLink")}
          </Button>
        )}
        {payment.error ? (
          <p role="alert" className="text-sm text-red-700">
            {billingErrorMessage(t, payment.error, "errors.payment")}
          </p>
        ) : null}
      </section>
      {!admin && <GraceNotice subscription={data} />}
      {!admin &&
        canPay &&
        !data.billingSuspendedAt &&
        data.status === "active" &&
        data.selection &&
        data.planVersionId && (
          <SubscriptionChanges
            subscription={data}
            selection={data.selection}
            planVersionId={data.planVersionId}
          />
        )}
      {admin && canPay && (
        <CashPaymentForm
          subscriptionId={id}
          billingPeriod={data.billingPeriod}
        />
      )}
      <InvoiceHistory
        subscriptionId={id}
        admin={admin}
        canRetry={!admin && canPay}
      />
      {confirm && (
        <ConfirmDialog
          open
          title={t("cancel")}
          description={t("cancelQuestion")}
          confirmLabel={t("cancel")}
          pending={cancellation.isPending}
          error={
            cancellation.error
              ? billingErrorMessage(t, cancellation.error, "errors.cancel")
              : undefined
          }
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            if (!cancellation.isPending)
              cancellation.mutate(undefined, {
                onSuccess: () => setConfirm(false),
              });
          }}
        />
      )}
    </div>
  );
};

export const OrganizationBilling = ({
  organizationId,
  admin = false,
}: {
  organizationId: string;
  admin?: boolean;
}) => {
  const { t } = useTranslation("billing");
  const { t: common } = useTranslation("common");
  const invoices = useInvoices({ organizationId }, 1, 1);
  if (invoices.isPending) {
    return (
      <p role="status" className="flex items-center gap-2">
        <Spinner /> {common("table.loading")}
      </p>
    );
  }
  if (invoices.isError)
    return (
      <LoadError
        message={t("errors.load")}
        onRetry={() => void invoices.refetch()}
      />
    );
  const current = invoices.data.data[0];
  return current ? (
    <SubscriptionBilling
      key={current.subscriptionId}
      id={current.subscriptionId}
      admin={admin}
    />
  ) : (
    <p className="text-sm">{t("noSubscription")}</p>
  );
};
