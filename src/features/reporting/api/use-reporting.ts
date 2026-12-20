import { queryOptions, useQueries, useQuery } from "@tanstack/react-query";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { canViewReports } from "@/features/auth/roles";
import {
  dashboardSummarySchema,
  reportingPeriods,
  technicianMetricsSchema,
  type DashboardSummary,
  type reportingDates,
} from "@/features/reporting/reporting-model";
import {
  getWorkOrderPage,
  workOrderParams,
  workOrdersKey,
} from "@/features/work-orders/api/use-work-orders";
import type { WorkOrderFilters } from "@/features/work-orders/work-order-list";
import { maintenanceApi, parseApiResponse } from "@/lib/api-client";

type DashboardTotal = Pick<DashboardSummary, "total"> &
  Partial<DashboardSummary>;
const reportingKey = [...workOrdersKey, "reporting"] as const;

const summaryOptions = (user: CurrentUser, filters: WorkOrderFilters) =>
  queryOptions({
    queryKey: [
      ...reportingKey,
      "summary",
      user.userId,
      user.role,
      user.orgId,
      filters,
    ],
    queryFn: async ({ signal }): Promise<DashboardTotal> => {
      if (!canViewReports(user))
        return {
          total: (await getWorkOrderPage(filters, signal, 1)).meta.total,
        };
      return parseApiResponse(
        dashboardSummarySchema,
        await maintenanceApi(`dashboard/summary?${workOrderParams(filters)}`, {
          signal,
        }),
      );
    },
  });

export const usePeriodTotals = (
  user: CurrentUser,
  scope: WorkOrderFilters,
  dates: ReturnType<typeof reportingDates>,
) =>
  useQueries({
    queries: reportingPeriods.map((period) => ({
      ...summaryOptions(user, { ...scope, [period]: dates[period] }),
      refetchInterval: 30_000,
    })),
  });

export const useCategoryTotals = (
  user: CurrentUser,
  filters: WorkOrderFilters,
  codes: string[],
) =>
  useQueries({
    queries: codes.map((category) =>
      summaryOptions(user, { ...filters, category }),
    ),
  });

export const useReportTechnicians = (
  user: CurrentUser,
  filters: WorkOrderFilters,
) =>
  useQuery({
    queryKey: [
      ...reportingKey,
      "technicians",
      user.userId,
      user.role,
      user.orgId,
      filters,
    ],
    queryFn: async ({ signal }) =>
      parseApiResponse(
        technicianMetricsSchema,
        await maintenanceApi(
          `dashboard/technicians?${workOrderParams(filters)}`,
          { signal },
        ),
      ),
  });
