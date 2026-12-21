import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { LoadError } from "@/components/molecules/load-error";
import { SelectField } from "@/components/molecules/select-field";
import { WorkOrderCsvDownload } from "@/components/organisms/work-order-csv-download";
import { WorkOrderFilters } from "@/components/organisms/work-order-filters";
import { WorkOrderTable } from "@/components/organisms/work-order-table";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { useAuth } from "@/features/auth/auth-context";
import { useCatalogCategories } from "@/features/catalog/api/use-catalog";
import { useTechnicianDirectory } from "@/features/people/api/use-people";
import {
  useDispatchNotices,
  useWorkOrders,
} from "@/features/work-orders/api/use-work-orders";
import {
  defaultWorkOrderDirection,
  scopedWorkOrderFilters,
  workOrderListOptions,
  workOrderSortBy,
  workOrderSortFields,
  workOrderSortOrder,
  type WorkOrderSearch,
} from "@/features/work-orders/work-order-list";
import { workOrderDirectoryRoles } from "@/features/work-orders/work-order-model";
import { ApiError } from "@/lib/api-client";

const WorkOrders = ({ user }: { user: CurrentUser }) => {
  const { t } = useTranslation("work-orders");
  const { t: reporting } = useTranslation("reporting");
  const notices = useDispatchNotices(user);
  const search = useSearch({ from: "/dashboard-layout/work-orders" });
  const navigate = useNavigate({ from: "/work-orders" });
  const { views, view, page, sortBy, sortOrder } = workOrderListOptions(
    user,
    search,
  );
  const filters = scopedWorkOrderFilters(user, search);
  const listFilters = {
    ...filters,
    assigneeId: view === "jobs" ? user.userId : filters.assigneeId,
    assigneeIds: view === "jobs" ? undefined : filters.assigneeIds,
    reporterId: view === "reports" ? user.userId : filters.reporterId,
    page,
    sortBy,
    sortOrder,
  };
  const list = useWorkOrders(listFilters, search.attention);
  const categories = useCatalogCategories();
  const directory = useTechnicianDirectory(workOrderDirectoryRoles(user));
  const names = new Map(
    directory.data?.map(({ userId, fullName }) => [userId, fullName]),
  );
  names.set(user.userId, user.fullName);
  const [resetCount, setResetCount] = useState(0);
  const formFilters = {
    ...search,
    view,
    mode: filters.mode,
    assigneeId: view === "jobs" ? undefined : filters.assigneeId,
  };
  const lastPage = list.data && Math.max(1, list.data.meta.totalPages);
  const period = search.day ?? search.month ?? search.year;

  useEffect(() => {
    if (lastPage !== undefined && page > lastPage) {
      void navigate({
        search: (previous) => ({ ...previous, page: lastPage }),
        replace: true,
      });
    }
  }, [lastPage, page, navigate]);

  const sort = (field: typeof sortBy, direction: typeof sortOrder) => {
    void navigate({
      search: {
        ...search,
        sortBy: field,
        sortOrder: direction,
        page: undefined,
      },
    });
  };
  const updateFilters = (next: WorkOrderSearch) => {
    void navigate({
      search: {
        ...next,
        page: undefined,
        sortBy: search.sortBy,
        sortOrder: search.sortOrder,
      },
    });
  };

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("list.title")}
        </h1>
        <div className="flex flex-wrap items-start gap-3">
          <WorkOrderCsvDownload
            filters={listFilters}
            attention={search.attention}
            total={list.isSuccess ? list.data.meta.total : undefined}
            matchedAt={list.dataUpdatedAt}
          />
          <Link
            to="/report"
            className="inline-flex min-h-10 items-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            {t("report.title")}
          </Link>
        </div>
      </header>
      {notices.data && notices.data.length > 0 && (
        <section
          aria-live="polite"
          className="space-y-2 rounded-lg border border-brand-border bg-brand-surface p-4"
        >
          <h2 className="font-semibold">{t("dispatch.title")}</h2>
          <ul className="space-y-2">
            {notices.data.map(({ id, number, title, outcome }) => (
              <li className="text-sm" key={id}>
                <span className="font-medium">{t(`dispatch.${outcome}`)}</span>{" "}
                {outcome === "offered" ? (
                  t("dispatch.order", { number, title })
                ) : (
                  <Link
                    to="/work-orders/$id"
                    params={{ id }}
                    search={search}
                    className="underline underline-offset-2"
                  >
                    {t("dispatch.order", { number, title })}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {(period || search.attention) && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {period && (
            <Link
              to="/work-orders"
              search={{
                ...search,
                day: undefined,
                month: undefined,
                year: undefined,
                page: undefined,
              }}
              className="rounded-sm text-brand-accent-text underline underline-offset-4 focus-visible:outline-2"
            >
              {reporting("filters.clearPeriod", { period })}
            </Link>
          )}
          {search.attention && (
            <Link
              to="/work-orders"
              search={{
                ...search,
                attention: undefined,
                priority:
                  search.attention === "urgent" ? undefined : search.priority,
                page: undefined,
              }}
              className="rounded-sm text-brand-accent-text underline underline-offset-4 focus-visible:outline-2"
            >
              {reporting(`filters.clearAttention.${search.attention}`)}
            </Link>
          )}
        </div>
      )}
      <WorkOrderFilters
        key={JSON.stringify([formFilters, resetCount])}
        filters={formFilters}
        views={views}
        categories={categories.data ?? []}
        people={directory.data ?? []}
        showMode={user.role === "platform_admin"}
        onApply={updateFilters}
        onClear={() => {
          updateFilters({});
          setResetCount((count) => count + 1);
        }}
      />
      <div className="flex flex-wrap gap-3 sm:justify-end">
        <SelectField
          label={t("list.sortBy")}
          value={sortBy}
          onChange={(event) => {
            const field = workOrderSortBy.parse(event.currentTarget.value);
            sort(field, defaultWorkOrderDirection(field));
          }}
        >
          {workOrderSortFields.map((field) => (
            <option key={field} value={field}>
              {t(`list.sort.${field}`)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t("list.sortOrder")}
          value={sortOrder}
          onChange={(event) =>
            sort(sortBy, workOrderSortOrder.parse(event.currentTarget.value))
          }
        >
          {workOrderSortOrder.options.map((direction) => (
            <option key={direction} value={direction}>
              {sortBy === "assignment"
                ? t(`list.assignmentOrder.${direction}`)
                : t(`list.order.${direction}`)}
            </option>
          ))}
        </SelectField>
      </div>
      {list.isError ? (
        <LoadError
          message={
            list.error instanceof ApiError &&
            list.error.code === "WORK_ORDER_INVALID_DATE_RANGE"
              ? t("list.invalidDates")
              : list.error instanceof ApiError &&
                  list.error.code === "WORK_ORDER_INVALID_ELAPSED_RANGE"
                ? reporting("filters.invalidDuration")
                : t("list.loadError")
          }
          onRetry={() => void list.refetch()}
        />
      ) : (
        <WorkOrderTable
          rows={list.data?.data ?? []}
          search={search}
          sortBy={sortBy}
          sortOrder={sortOrder}
          assigneeName={(id) => names.get(id) ?? id}
          loading={
            list.isPending || (lastPage !== undefined && page > lastPage)
          }
          page={page}
          totalPages={lastPage ?? 1}
          onPageChange={(next) =>
            void navigate({ search: { ...search, page: next } })
          }
          onSortChange={sort}
        />
      )}
    </section>
  );
};

export const WorkOrdersPage = () => {
  const { user } = useAuth();
  return user && <WorkOrders user={user} />;
};
