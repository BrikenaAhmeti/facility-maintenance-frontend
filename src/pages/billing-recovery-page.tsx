import { Link, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { FormField } from "@/components/molecules/form-field";
import { LoadError } from "@/components/molecules/load-error";
import { TestPaymentOptions } from "@/components/molecules/test-payment-options";
import { useAuth } from "@/features/auth/auth-context";
import {
  useBillingRecovery,
  useRequestBillingRecovery,
} from "@/features/billing/api/use-billing-recovery";
import { billingErrorMessage } from "@/features/billing/billing-errors";
import {
  clearRecoveryLink,
  readRecoveryLink,
} from "@/features/billing/recovery-link";
import { euro } from "@/features/plans/plan-model";
import type { TestPaymentOutcome } from "@/features/registration/checkout-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

const linkClass =
  "rounded-sm text-sm font-semibold text-brand-accent-text underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4";

const RecoveryRequest = () => {
  const { t } = useTranslation("billing");
  const { t: auth } = useTranslation("auth");
  const request = useRequestBillingRecovery();
  const form = useFormValidation(
    z.object({
      email: z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.email(auth("validation.emailInvalid"))),
    }),
    { email: "" },
  );
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">{t("recovery.title")}</h1>
      {request.isSuccess ? (
        <p role="status">{t("recovery.requested")}</p>
      ) : (
        <>
          <p>{t("recovery.instructions")}</p>
          <form
            className="grid gap-3"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              const values = form.validate();
              if (values.success && !request.isPending)
                request.mutate(values.data.email);
            }}
          >
            <FormField
              {...form.field("email")}
              type="email"
              autoComplete="email"
              label={auth("email")}
              required
            />
            {request.error ? (
              <p role="alert" className="text-sm text-red-700">
                {t("errors.recovery")}
              </p>
            ) : null}
            <Button
              type="submit"
              loading={request.isPending}
              className="justify-self-start"
            >
              {t("recovery.request")}
            </Button>
          </form>
        </>
      )}
      <Link to="/login" className={linkClass}>
        {auth("goToSignIn")}
      </Link>
    </section>
  );
};

const InvalidRecovery = () => {
  const { t } = useTranslation("billing");
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">{t("recovery.title")}</h1>
      <p role="alert">{t("recovery.invalid")}</p>
      <Link
        to="/subscription-recovery"
        className={linkClass}
        onClick={clearRecoveryLink}
      >
        {t("recovery.request")}
      </Link>
    </section>
  );
};

const RecoveryCheckout = ({ id, token }: { id: string; token: string }) => {
  const { t, i18n } = useTranslation("billing");
  const { t: auth } = useTranslation("auth");
  const { t: common } = useTranslation("common");
  const { status, checkout } = useBillingRecovery(id, token);
  const linkInvalid = [status.error, checkout.error].some(
    (error) => error instanceof ApiError && error.statusCode === 401,
  );
  if (linkInvalid) return <InvalidRecovery />;
  if (status.isPending || !status.isFetchedAfterMount) {
    return (
      <p role="status" className="flex items-center gap-2">
        <Spinner /> {common("table.loading")}
      </p>
    );
  }
  if (status.isError)
    return (
      <LoadError
        message={t("errors.load")}
        onRetry={() => void status.refetch()}
      />
    );
  const { invoice } = status.data;
  if (invoice?.status === "paid") {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">{t("recovery.paid")}</h1>
        <p>{euro(invoice.totalCents, i18n.resolvedLanguage)}</p>
        <p>{t("recovery.paidMessage")}</p>
        <Link to="/login" className={linkClass} onClick={clearRecoveryLink}>
          {auth("goToSignIn")}
        </Link>
      </section>
    );
  }
  const busy = status.isFetching || checkout.isPending;
  const submit = (outcome?: TestPaymentOutcome) => {
    if (!busy) checkout.mutate(outcome);
  };
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">{t("recovery.title")}</h1>
      {invoice ? (
        <p className="font-semibold">
          {euro(invoice.totalCents, i18n.resolvedLanguage)}
        </p>
      ) : null}
      {invoice?.paymentAttempt?.status === "failed" && (
        <p role="status">{t("declined")}</p>
      )}
      {invoice?.paymentAttempt?.status === "cancelled" && (
        <p role="status">{t("paymentCancelled")}</p>
      )}
      {invoice?.paymentAttempt?.status === "pending" && (
        <p role="status">{t("recovery.waiting")}</p>
      )}
      {invoice?.status === "void" ? (
        <p>{t("status.void")}</p>
      ) : (
        <>
          <Button
            variant="secondary"
            loading={checkout.isPending}
            disabled={busy}
            onClick={() => submit()}
          >
            {t(invoice ? "retry" : "recovery.openInvoice")}
          </Button>
          {invoice && <TestPaymentOptions disabled={busy} onChoose={submit} />}
        </>
      )}
      {checkout.error ? (
        <p role="alert" className="text-sm text-red-700">
          {billingErrorMessage(t, checkout.error, "errors.payment")}
        </p>
      ) : null}
    </section>
  );
};

export const BillingRecoveryPage = () => {
  const { user } = useAuth();
  const { subscriptionId } = useSearch({
    from: "/auth-layout/subscription-recovery",
  });
  if (!subscriptionId || (user && user.role !== "client_admin"))
    return <RecoveryRequest />;
  const token = readRecoveryLink(subscriptionId);
  return token ? (
    <RecoveryCheckout key={subscriptionId} id={subscriptionId} token={token} />
  ) : (
    <InvalidRecovery />
  );
};
