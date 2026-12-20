import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Spinner } from "@/components/atoms/spinner";
import { LoadError } from "@/components/molecules/load-error";
import { SelectField } from "@/components/molecules/select-field";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { canViewReports } from "@/features/auth/roles";
import { useCatalogCategories } from "@/features/catalog/api/use-catalog";
import { catalogName } from "@/features/catalog/catalog-model";
import {
  useCategoryTotals,
  usePeriodTotals,
} from "@/features/reporting/api/use-reporting";
import {
  reportingDate,
  reportingDates,
  reportingPeriods,
  type ReportingPeriod,
} from "@/features/reporting/reporting-model";
import { useOpenWorkOrders } from "@/features/work-orders/api/use-work-orders";
import {
  scopedWorkOrderFilters,
  workOrderMode,
} from "@/features/work-orders/work-order-list";
import { isOverdueWorkOrder } from "@/features/work-orders/work-order-model";

const panel =
  "space-y-4 rounded-xl border border-brand-border bg-brand-surface p-4 sm:p-5";

export const ReportingOverview = ({ user }: { user: CurrentUser }) => {
  const { t, i18n } = useTranslation("reporting");
  const { t: common } = useTranslation("common");
  const [period, setPeriod] = useState<ReportingPeriod>("day");
  const [mode, setMode] =
    useState<(typeof workOrderMode.options)[number]>("managed");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const scope = scopedWorkOrderFilters(user, { mode });
  const dates = reportingDates(new Date(now));
  const filters = { ...scope, [period]: dates[period] };
  const search = { ...filters, view: "all" as const };
  const totals = usePeriodTotals(user, scope, dates);
  const current = totals[reportingPeriods.indexOf(period)].data;
  const useSummary = canViewReports(user);
  const dispatcher = user.role === "dispatcher";
  const open = useOpenWorkOrders(
    user,
    dispatcher ? scope : filters,
    !useSummary,
  );
  const currentOpen = open.data?.filter(
    ({ createdAt }) =>
      !dispatcher ||
      (createdAt &&
        reportingDate(new Date(createdAt)).startsWith(dates[period])),
  );
  const urgent = useSummary
    ? current?.urgent
    : currentOpen?.filter(({ priority }) => priority === "urgent").length;
  const overdue = useSummary
    ? current?.overdue
    : currentOpen?.filter((order) => isOverdueWorkOrder(order, now)).length;
  const categories = useCatalogCategories();
  const options = categories.data ?? [];
  const counts = useCategoryTotals(
    user,
    filters,
    options.map(({ code }) => code),
  );
  const totalsError = totals.some((item) => item.isError);
  const chartError = categories.isError || counts.some((item) => item.isError);
  const chartPending =
    categories.isPending || counts.some((item) => item.isPending);
  const bars = options
    .map((category, index) => ({
      code: category.code,
      label: catalogName(category, i18n.resolvedLanguage),
      count: counts[index].data?.total ?? 0,
    }))
    .filter(({ count }) => count > 0);
  const other = Math.max(
    0,
    (current?.total ?? 0) - bars.reduce((sum, { count }) => sum + count, 0),
  );
  const largest = Math.max(1, other, ...bars.map(({ count }) => count));
  const number = new Intl.NumberFormat(i18n.resolvedLanguage);

  return (
    <section className={panel} aria-label={t("dashboard.title")}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-lg font-semibold">{t("dashboard.title")}</h2>
        {user.role === "platform_admin" && (
          <SelectField
            label={t("mode.label")}
            value={mode}
            onChange={(event) =>
              setMode(workOrderMode.parse(event.currentTarget.value))
            }
          >
            {workOrderMode.options.map((value) => (
              <option key={value} value={value}>
                {t(`mode.${value}`)}
              </option>
            ))}
          </SelectField>
        )}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {reportingPeriods.map((option, index) => (
          <button
            key={option}
            type="button"
            aria-pressed={period === option}
            className="grid cursor-pointer gap-1 rounded-lg border border-brand-border p-3 text-left hover:bg-brand-ground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent-text aria-pressed:border-brand-accent-text aria-pressed:bg-brand-ground"
            onClick={() => setPeriod(option)}
          >
            <span className="text-sm font-medium">
              {t(`dashboard.period.${option}`)}
            </span>
            <span className="text-2xl font-semibold tabular-nums">
              {totals[index].data === undefined
                ? t("notAvailable")
                : number.format(totals[index].data.total)}
            </span>
          </button>
        ))}
      </div>
      {totalsError && (
        <LoadError
          message={t("dashboard.loadError")}
          onRetry={() =>
            totals
              .filter((item) => item.isError)
              .forEach((item) => void item.refetch())
          }
        />
      )}
      <div className="flex flex-wrap gap-4">
        <Link
          to="/work-orders"
          search={{ ...search, priority: "urgent", attention: "urgent" }}
          className="rounded-sm text-sm font-semibold text-red-700 underline underline-offset-4 focus-visible:outline-2"
        >
          {urgent === undefined
            ? t("dashboard.urgent")
            : t("dashboard.urgentCount", { total: number.format(urgent) })}
        </Link>
        <Link
          to="/work-orders"
          search={{ ...search, attention: "overdue" }}
          className="rounded-sm text-sm font-semibold text-brand-deep underline underline-offset-4 focus-visible:outline-2"
        >
          {overdue === undefined
            ? t("dashboard.overdue")
            : t("dashboard.overdueCount", { total: number.format(overdue) })}
        </Link>
      </div>
      {!useSummary && open.isError && (
        <LoadError
          message={t("dashboard.attentionError")}
          onRetry={() => void open.refetch()}
        />
      )}
      <div className="space-y-2 border-t border-brand-border pt-4">
        <h3 className="font-semibold">{t("dashboard.categories")}</h3>
        {chartError ? (
          <LoadError
            message={t("dashboard.categoryError")}
            onRetry={() => {
              if (categories.isError) void categories.refetch();
              counts
                .filter((item) => item.isError)
                .forEach((item) => void item.refetch());
            }}
          />
        ) : chartPending ? (
          <p role="status" className="flex items-center gap-2 text-sm">
            <Spinner />
            {common("table.loading")}
          </p>
        ) : bars.length || other ? (
          <ul className="space-y-1">
            {bars.map(({ code, label, count }) => (
              <li key={code}>
                <Link
                  to="/work-orders"
                  search={{ ...search, category: code }}
                  aria-label={t("dashboard.categoryLink", {
                    category: label,
                    total: number.format(count),
                  })}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(3rem,2fr)_auto] items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-brand-ground focus-visible:outline-2 focus-visible:outline-brand-accent-text"
                >
                  <span className="font-medium wrap-anywhere">{label}</span>
                  <span
                    aria-hidden="true"
                    className="h-2 rounded-full bg-brand-ground"
                  >
                    <span
                      className="block h-full rounded-full bg-brand-accent-text"
                      style={{ width: `${(count / largest) * 100}%` }}
                    />
                  </span>
                  <span className="tabular-nums">{number.format(count)}</span>
                </Link>
              </li>
            ))}
            {other > 0 && (
              <li className="grid grid-cols-[minmax(0,1fr)_minmax(3rem,2fr)_auto] items-center gap-3 px-2 py-2 text-sm">
                <span>{t("dashboard.otherCategories")}</span>
                <span
                  aria-hidden="true"
                  className="h-2 rounded-full bg-brand-ground"
                >
                  <span
                    className="block h-full rounded-full bg-brand-accent-text"
                    style={{ width: `${(other / largest) * 100}%` }}
                  />
                </span>
                <span className="tabular-nums">{number.format(other)}</span>
              </li>
            )}
          </ul>
        ) : (
          <p className="text-sm text-brand-accent-text">
            {t("dashboard.noCategories")}
          </p>
        )}
      </div>
    </section>
  );
};
