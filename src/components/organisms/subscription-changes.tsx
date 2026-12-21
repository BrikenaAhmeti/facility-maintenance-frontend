import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { LoadError } from "@/components/molecules/load-error";
import { StatusBadge } from "@/components/molecules/status-badge";
import { TestPaymentOptions } from "@/components/molecules/test-payment-options";
import { SubscriptionChangeForm } from "@/components/organisms/subscription-change-form";
import { useBillingPayment } from "@/features/billing/api/use-billing";
import {
  useAcceptSubscriptionChange,
  useQuoteSubscriptionChange,
  useSubscriptionChange,
} from "@/features/billing/api/use-subscription-changes";
import {
  billingErrorKey,
  billingErrorMessage,
} from "@/features/billing/billing-errors";
import {
  formatBillingDate,
  type Subscription,
} from "@/features/billing/billing-model";
import type {
  SubscriptionChange,
  SubscriptionSelection,
} from "@/features/billing/subscription-change-model";
import { euro } from "@/features/plans/plan-model";
import type { TestPaymentOutcome } from "@/features/registration/checkout-model";
import { siteAddressKey } from "@/features/registration/registration-quote";
import { ApiError } from "@/lib/api-client";

const Locations = ({ selection }: { selection: SubscriptionSelection }) => {
  const { t } = useTranslation("registration");
  const { t: billing } = useTranslation("billing");
  const pricing = new Map(
    selection.pricing.snapshot.sites.map((site) => [
      siteAddressKey(site),
      site,
    ]),
  );
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {selection.sites.map((site) => {
        const price = pricing.get(siteAddressKey(site));
        return (
          <li
            key={site.ref}
            className="space-y-1 rounded-md border border-brand-border p-3 text-sm wrap-anywhere"
          >
            <p className="font-semibold">{site.name}</p>
            <p>
              {t("quote.addressLine", {
                city: site.city,
                address: site.address,
              })}
            </p>
            <p>{t(`sites.scopes.${site.scope}`)}</p>
            {price?.coveredUnitCount !== undefined && (
              <p>
                {billing("changes.coveredUnits", {
                  count: price.coveredUnitCount,
                })}
              </p>
            )}
            {price?.extras.map(({ code, quantity }) => (
              <p key={code}>
                {t("quote.extraLine", {
                  extra: billing(`lines.${code}`),
                  count: quantity,
                })}
              </p>
            ))}
          </li>
        );
      })}
    </ul>
  );
};

const changeExpired = (change: SubscriptionChange) =>
  Date.parse(change.expiresAt) <= Date.now();

const ChangeReview = ({
  change,
  billingPeriod,
  deadlinePassed,
}: {
  change: SubscriptionChange;
  billingPeriod: Subscription["billingPeriod"];
  deadlinePassed: boolean;
}) => {
  const { t, i18n } = useTranslation("billing");
  const { t: registration } = useTranslation("registration");
  const accept = useAcceptSubscriptionChange(change.subscriptionId);
  const payment = useBillingPayment();
  const running = useRef(false);
  const ongoing = accept.isPending || payment.isPending;
  const { state } = change;
  const timeLimited = state === "quoted" || state === "awaiting_payment";
  const expired = timeLimited && (deadlinePassed || changeExpired(change));
  const money = (cents: number) => euro(cents, i18n.resolvedLanguage);
  const date = formatBillingDate(change.termEndsAt, i18n.resolvedLanguage);
  const renewal = change.timing === "renewal";
  const recurring =
    billingPeriod === "monthly"
      ? change.selection.pricing.monthlyTotalCents
      : change.selection.pricing.annualTotalCents;
  const failed = accept.error || payment.error;
  const run = (action: () => Promise<unknown>) => {
    if (running.current || expired || changeExpired(change)) return;
    running.current = true;
    void action()
      .catch(() => undefined)
      .finally(() => {
        running.current = false;
      });
  };
  const pay = (testOutcome?: TestPaymentOutcome) => {
    const { invoiceId } = change;
    if (invoiceId && state === "awaiting_payment")
      run(() => payment.mutateAsync({ invoiceId, testOutcome }));
  };

  return (
    <section
      aria-label={t("changes.reviewTitle")}
      className="space-y-4 border-t border-brand-border pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t("changes.reviewTitle")}</h3>
        <StatusBadge
          tone={
            state === "applied"
              ? "success"
              : state === "blocked"
                ? "danger"
                : "neutral"
          }
        >
          {t(expired ? "changes.expired" : `changes.status.${state}`)}
        </StatusBadge>
      </div>
      <p className="text-sm">
        {change.selection.pricing.snapshot.planName} ·{" "}
        {registration(
          `maintenanceModes.${change.selection.pricing.snapshot.maintenanceMode}.label`,
        )}
      </p>
      <Locations selection={change.selection} />
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-medium">
            {t(
              billingPeriod === "monthly"
                ? "changes.nextMonthly"
                : "changes.nextAnnual",
            )}
          </dt>
          <dd className="tabular-nums">{money(recurring)}</dd>
        </div>
        {change.proration && (
          <div>
            <dt className="font-medium">
              {t(state === "applied" ? "changes.oneTime" : "changes.dueNow")}
            </dt>
            <dd className="tabular-nums">
              {money(change.proration.amountCents)}
            </dd>
            {change.proration.termDays > 0 && (
              <dd>
                {t("changes.days", {
                  remaining: change.proration.remainingDays,
                  total: change.proration.termDays,
                })}
              </dd>
            )}
          </div>
        )}
      </dl>
      {renewal && state === "quoted" && (
        <p className="text-sm">{t("changes.atRenewal", { date })}</p>
      )}
      {state === "scheduled" && (
        <p role="status" className="text-sm">
          {t("changes.scheduled", { date })}
        </p>
      )}
      {state === "applied" && (
        <p role="status" className="text-sm">
          {t("changes.applied")}
        </p>
      )}
      {state === "blocked" && (
        <p role="alert" className="text-sm text-red-700">
          {t(billingErrorKey(change.blockedReason) ?? "changes.errors.blocked")}
        </p>
      )}
      {expired && (
        <p role="status" className="text-sm">
          {t("changes.errors.expired")}
        </p>
      )}
      {state === "quoted" && !expired && (
        <Button
          size="sm"
          loading={accept.isPending}
          onClick={() => run(() => accept.mutateAsync(change.id))}
        >
          {t(
            renewal
              ? "changes.schedule"
              : change.proration?.amountCents
                ? "changes.continuePayment"
                : "changes.apply",
          )}
        </Button>
      )}
      {state === "awaiting_payment" &&
        Boolean(change.invoiceId) &&
        !expired && (
          <div className="space-y-2">
            {payment.data?.paymentAttempt?.status === "failed" && (
              <p role="status" className="text-sm">
                {t("declined")}
              </p>
            )}
            {payment.data?.paymentAttempt?.status === "cancelled" && (
              <p role="status" className="text-sm">
                {t("paymentCancelled")}
              </p>
            )}
            {payment.data?.paymentAttempt?.status === "pending" && (
              <p role="status" className="text-sm">
                {t("attemptReady")}
              </p>
            )}
            <Button
              size="sm"
              variant="secondary"
              disabled={ongoing}
              onClick={() => pay()}
            >
              {t("changes.openPayment")}
            </Button>
            <TestPaymentOptions disabled={ongoing} onChoose={pay} />
          </div>
        )}
      {failed && (
        <p role="alert" className="text-sm text-red-700">
          {billingErrorMessage(
            t,
            failed,
            payment.error ? "errors.payment" : "changes.errors.accept",
          )}
        </p>
      )}
    </section>
  );
};

export const SubscriptionChanges = ({
  subscription,
  selection,
  planVersionId,
}: {
  subscription: Subscription;
  selection: SubscriptionSelection;
  planVersionId: string;
}) => {
  const { t, i18n } = useTranslation("billing");
  const { t: common } = useTranslation("common");
  const { t: registration } = useTranslation("registration");
  const { change: changeId } = useSearch({
    from: "/dashboard-layout/client/billing",
  });
  const navigate = useNavigate({ from: "/client/billing" });
  const [editing, setEditing] = useState<"add" | "edit">();
  const quote = useQuoteSubscriptionChange(subscription.id);
  const changeQuery = useSubscriptionChange(subscription.id, changeId);
  const change = changeQuery.data;
  const [expiredId, setExpiredId] = useState<string>();
  const expiresAt = change?.expiresAt;
  useEffect(() => {
    if (!changeId || !expiresAt) return;
    const timer = window.setTimeout(
      () => setExpiredId(changeId),
      Math.max(0, Date.parse(expiresAt) - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [changeId, expiresAt]);
  const deadlinePassed = Boolean(
    change && (expiredId === change.id || changeExpired(change)),
  );
  const awaitingPayment =
    change?.state === "awaiting_payment" && !deadlinePassed;
  const draft =
    editing === "edit" &&
    change &&
    ["quoted", "blocked", "superseded"].includes(change.state)
      ? change
      : undefined;
  const snapshot = selection.pricing.snapshot;
  const failure = changeQuery.error;
  const setChangeId = (id?: string) =>
    void navigate({ search: { change: id }, replace: true });
  const begin = (next: "add" | "edit") => {
    quote.reset();
    setEditing(next);
  };

  return (
    <section
      aria-label={t("changes.locations")}
      className="space-y-4 rounded-lg border border-brand-border bg-brand-surface p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-semibold">{t("changes.locations")}</h2>
          <p className="text-sm">
            {snapshot.planName} ·{" "}
            {registration(`maintenanceModes.${snapshot.maintenanceMode}.label`)}
          </p>
          <p className="text-sm tabular-nums">
            {euro(
              subscription.billingPeriod === "monthly"
                ? selection.pricing.monthlyTotalCents
                : selection.pricing.annualTotalCents,
              i18n.resolvedLanguage,
            )}{" "}
            · {t(subscription.billingPeriod)}
          </p>
        </div>
        {!editing &&
          !awaitingPayment &&
          !(changeId && changeQuery.isPending) && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => begin("add")}>
                {t("changes.addLocation")}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => begin("edit")}
              >
                {t("changes.edit")}
              </Button>
            </div>
          )}
      </div>
      <Locations selection={selection} />
      {changeId && changeQuery.isPending && (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Spinner /> {common("table.loading")}
        </p>
      )}
      {failure &&
        (failure instanceof ApiError && failure.statusCode === 404 ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm">
              {t("changes.errors.missing")}
            </p>
            <Button size="sm" variant="secondary" onClick={() => setChangeId()}>
              {common("dialog.close")}
            </Button>
          </div>
        ) : (
          <LoadError
            message={t("changes.errors.load")}
            onRetry={() => void changeQuery.refetch()}
          />
        ))}
      {editing ? (
        <SubscriptionChangeForm
          selection={selection}
          currentPlanId={planVersionId}
          draft={draft}
          addLocation={editing === "add"}
          pending={quote.isPending}
          error={
            quote.error
              ? billingErrorMessage(t, quote.error, "changes.errors.quote")
              : undefined
          }
          onClose={() => setEditing(undefined)}
          onQuote={(input) =>
            quote.mutate(input, {
              onSuccess: (saved) => {
                setChangeId(saved.id);
                setEditing(undefined);
              },
            })
          }
        />
      ) : (
        change && (
          <ChangeReview
            key={change.id}
            change={change}
            billingPeriod={subscription.billingPeriod}
            deadlinePassed={deadlinePassed}
          />
        )
      )}
    </section>
  );
};
