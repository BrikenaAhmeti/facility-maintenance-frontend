import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { LoadError } from "@/components/molecules/load-error";
import { ReportFilters } from "@/components/organisms/report-filters";
import { TechnicianWorkloads } from "@/components/organisms/technician-workloads";
import { WorkOrderCsvDownload } from "@/components/organisms/work-order-csv-download";
import { WorkOrderTable } from "@/components/organisms/work-order-table";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { useAuth } from "@/features/auth/auth-context";
import { canViewReports } from "@/features/auth/roles";
import { useCatalogCategories } from "@/features/catalog/api/use-catalog";
import { useClientDirectory } from "@/features/clients/api/use-clients";
import { usePeopleDirectory } from "@/features/people/api/use-people";
import { useCities } from "@/features/plans/api/use-plans";
import { catalogLabel } from "@/features/plans/plan-model";
import { useReportTechnicians } from "@/features/reporting/api/use-reporting";
import { useWorkOrders } from "@/features/work-orders/api/use-work-orders";
import {
  scopedWorkOrderFilters,
  type WorkOrderFilters,
} from "@/features/work-orders/work-order-list";
import { ApiError } from "@/lib/api-client";

const Reports = ({ user }: { user: CurrentUser }) => {
  const { t, i18n } = useTranslation("reporting");
  const { t: workOrders } = useTranslation("work-orders");
  const search = useSearch({ from: "/dashboard-layout/reports" });
  const navigate = useNavigate({ from: "/reports" });
  const {
    page = 1,
    sortBy = "createdAt",
    sortOrder = "desc",
    ...filters
  } = scopedWorkOrderFilters(user, search);
  const listFilters = { ...filters, page, sortBy, sortOrder };
  const results = useWorkOrders(listFilters);
  const technicians = useReportTechnicians(user, filters);
  const clients = useClientDirectory(user.role === "platform_admin");
  const cities = useCities();
  const categories = useCatalogCategories();
  const people = usePeopleDirectory(user);
  const [resetCount, setResetCount] = useState(0);
  const names = new Map(
    people.data?.map(({ userId, fullName }) => [userId, fullName]),
  );
  names.set(user.userId, user.fullName);
  const personName = (id: string) => names.get(id) ?? id;
  const clientNames = new Map(clients.data?.map(({ id, name }) => [id, name]));
  const cityNames = new Map(
    cities.data?.map((city) => [
      city.code,
      catalogLabel(city, i18n.resolvedLanguage),
    ]),
  );
  const lastPage = results.data && Math.max(1, results.data.meta.totalPages);
  const sort = (field: typeof sortBy, direction: typeof sortOrder) =>
    void navigate({
      search: {
        ...search,
        sortBy: field,
        sortOrder: direction,
        page: undefined,
      },
    });
  const apply = (next: WorkOrderFilters) =>
    void navigate({
      search: { ...next, sortBy: search.sortBy, sortOrder: search.sortOrder },
    });

  useEffect(() => {
    if (lastPage !== undefined && page > lastPage) {
      void navigate({
        search: (previous) => ({ ...previous, page: lastPage }),
        replace: true,
      });
    }
  }, [lastPage, page, navigate]);

  const filterError =
    results.error instanceof ApiError ? results.error.code : undefined;
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("reports.title")}
        </h1>
        <WorkOrderCsvDownload
          filters={listFilters}
          total={results.isSuccess ? results.data.meta.total : undefined}
        />
      </header>
      <ReportFilters
        key={JSON.stringify([filters, resetCount])}
        user={user}
        filters={filters}
        clients={clients.data ?? []}
        cities={cities.data ?? []}
        categories={categories.data ?? []}
        people={people.data ?? []}
        onApply={apply}
        onClear={() => {
          apply({});
          setResetCount((count) => count + 1);
        }}
      />
      {results.isError ? (
        <LoadError
          message={
            filterError === "WORK_ORDER_INVALID_DATE_RANGE"
              ? t("filters.invalidDates")
              : filterError === "WORK_ORDER_INVALID_ELAPSED_RANGE"
                ? t("filters.invalidDuration")
                : workOrders("list.loadError")
          }
          onRetry={() => void results.refetch()}
        />
      ) : (
        <WorkOrderTable
          rows={results.data?.data ?? []}
          search={search}
          report={{
            clientName: (id) =>
              clientNames.get(id) ??
              (id === user.orgId ? t("filters.ownClient") : id),
            cityName: (code) => cityNames.get(code) ?? code,
            reporterName: personName,
          }}
          sortBy={sortBy}
          sortOrder={sortOrder}
          assigneeName={personName}
          loading={
            results.isPending || (lastPage !== undefined && page > lastPage)
          }
          page={page}
          totalPages={lastPage ?? 1}
          onPageChange={(next) =>
            void navigate({ search: { ...search, page: next } })
          }
          onSortChange={sort}
        />
      )}
      {technicians.isError ? (
        <LoadError
          message={t("workload.loadError")}
          onRetry={() => void technicians.refetch()}
        />
      ) : (
        <TechnicianWorkloads
          showTiming
          rows={technicians.data ?? []}
          personName={personName}
          loading={technicians.isPending}
        />
      )}
    </section>
  );
};

export const ReportsPage = () => {
  const { user } = useAuth();
  return user && canViewReports(user) && <Reports user={user} />;
};
