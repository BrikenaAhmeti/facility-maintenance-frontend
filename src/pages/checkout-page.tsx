import { Link, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { LoadError } from "@/components/molecules/load-error";
import { euro } from "@/features/plans/plan-model";
import {
  isCheckoutCredentialError,
  useCheckout,
} from "@/features/registration/api/use-checkout";
import type { CheckoutInvoice } from "@/features/registration/checkout-model";
import {
  clearCheckoutSession,
  readCheckoutSession,
} from "@/features/registration/checkout-session";
import { ApiError } from "@/lib/api-client";

const linkClass =
  "rounded-sm font-semibold text-brand-accent-text underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2";

const InvoiceSummary = ({ invoice }: { invoice: CheckoutInvoice }) => {
  const { t, i18n } = useTranslation("registration");
  const total = euro(invoice.totalCents, i18n.resolvedLanguage);
  return (
    <dl className="grid gap-3 rounded-lg border border-brand-border bg-brand-ground/40 p-4">
      <div className="space-y-1">
        <dt className="text-sm">{t("checkout.invoice")}</dt>
        <dd className="break-all font-medium">{invoice.id}</dd>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <dt className="font-semibold">
          {t(
            invoice.billingPeriod === "annual"
              ? "quote.annualTotal"
              : "quote.monthlyTotal",
          )}
        </dt>
        <dd className="text-xl font-semibold">{total}</dd>
      </div>
    </dl>
  );
};

const RegistrationCheckout = ({
  requestId,
  cashRequested,
}: {
  requestId: string;
  cashRequested: boolean;
}) => {
  const { t } = useTranslation("registration");
  const [session] = useState(() => readCheckoutSession(requestId));
  const { status, action } = useCheckout(requestId, session);
  const sandbox = import.meta.env.DEV;
  const sandboxDisabled =
    action.error instanceof ApiError &&
    action.error.code === "TEST_PAYMENT_DISABLED";
  const cash = cashRequested || !sandbox || sandboxDisabled;

  if (
    !session ||
    isCheckoutCredentialError(status.error) ||
    isCheckoutCredentialError(action.error)
  ) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">{t("checkout.resume")}</h1>
        <p>{t("checkout.resumeDescription")}</p>
        <Link
          to="/verify-email"
          search={{ requestId }}
          onClick={() => clearCheckoutSession(requestId)}
          className={linkClass}
        >
          {t("checkout.verifyAgain")}
        </Link>
      </section>
    );
  }

  if (status.isPending || !status.isFetchedAfterMount) {
    return (
      <p role="status" className="flex items-center gap-2">
        <Spinner /> {t("checkout.checking")}
      </p>
    );
  }

  if (status.isError) {
    return (
      <LoadError
        message={t("checkout.statusFailed")}
        onRetry={() => void status.refetch()}
      />
    );
  }

  const { invoice, status: registrationStatus } = status.data;

  if (registrationStatus === "approved" && invoice?.status === "paid") {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">{t("checkout.paid")}</h1>
        <InvoiceSummary invoice={invoice} />
        {invoice.receipt && (
          <p className="break-words text-sm">
            {t("checkout.receipt", { id: invoice.receipt.id })}
          </p>
        )}
        <p>{t("checkout.activationEmail")}</p>
        <Link to="/login" className={linkClass}>
          {t("signIn")}
        </Link>
      </section>
    );
  }

  if (
    registrationStatus !== "awaiting_payment" ||
    (invoice && invoice.status !== "pending")
  ) {
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">{t("checkout.title")}</h1>
        <p>
          {t(
            registrationStatus === "pending"
              ? "done.message"
              : "checkout.unavailable",
          )}
        </p>
      </section>
    );
  }

  const working = action.pending || status.isFetching;
  const attempt = invoice?.paymentAttempt?.status;
  const retrying = attempt === "failed" || attempt === "cancelled";
  const startAttempt = !invoice || (!cash && retrying);

  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold">
        {t(
          cash
            ? invoice
              ? "checkout.paymentPending"
              : "checkout.cash"
            : "checkout.title",
        )}
      </h1>
      {!cash && (
        <p className="rounded-lg border border-brand-border bg-brand-ground/60 p-3 text-sm font-semibold text-brand-deep">
          {t("checkout.sandboxLabel")}
        </p>
      )}
      {invoice && <InvoiceSummary invoice={invoice} />}
      {sandboxDisabled && (
        <p role="status" className="text-sm">
          {t("checkout.sandboxUnavailable")}
        </p>
      )}
      {Boolean(action.error) && !sandboxDisabled && (
        <p role="alert" className="text-sm text-red-700">
          {t("checkout.paymentFailed")}
        </p>
      )}
      {cash ? (
        <p className="text-sm">{t("checkout.cashInstructions")}</p>
      ) : retrying ? (
        <p role="status" className="text-sm text-red-700">
          {t(attempt === "failed" ? "checkout.declined" : "checkout.cancelled")}
        </p>
      ) : null}

      {startAttempt ? (
        <Button
          loading={action.pending}
          disabled={working}
          onClick={() => void action.submit(undefined)}
        >
          {t(retrying ? "checkout.retryTest" : "checkout.openInvoice")}
        </Button>
      ) : !cash ? (
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={working}
            onClick={() => void action.submit("success")}
          >
            {t("checkout.testSuccess")}
          </Button>
          <Button
            variant="secondary"
            disabled={working}
            onClick={() => void action.submit("decline")}
          >
            {t("checkout.testDecline")}
          </Button>
          <Button
            variant="secondary"
            disabled={working}
            onClick={() => void action.submit("cancel")}
          >
            {t("checkout.testCancel")}
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-4">
        <Button
          variant="secondary"
          size="sm"
          disabled={working}
          onClick={() => void status.refetch()}
        >
          {t("checkout.checkStatus")}
        </Button>
        {sandbox && !sandboxDisabled && (
          <Link
            to="/checkout"
            search={{ requestId, method: cash ? undefined : "cash" }}
            className={linkClass}
          >
            {t(cash ? "checkout.openSandbox" : "checkout.arrangeCash")}
          </Link>
        )}
      </div>
      {working && (
        <p role="status" className="text-sm">
          {t("checkout.checking")}
        </p>
      )}
    </section>
  );
};

export const CheckoutPage = () => {
  const { t } = useTranslation("registration");
  const { requestId, method } = useSearch({
    from: "/registration-layout/checkout",
  });

  if (requestId)
    return (
      <RegistrationCheckout
        key={requestId}
        requestId={requestId}
        cashRequested={method === "cash"}
      />
    );

  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-semibold">{t("checkout.title")}</h1>
      <p role="alert">{t("checkout.invalidLink")}</p>
      <Link to="/register" className={linkClass}>
        {t("wizard.title")}
      </Link>
    </section>
  );
};
