import { z } from "zod";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { isMaintenanceSupervisor } from "@/features/auth/roles";
import {
  workOrderPriorities,
  workOrderStatuses,
} from "@/features/work-orders/work-order-model";

export const workOrderSortFields = [
  "createdAt",
  "assignment",
  "dueAt",
  "number",
  "priority",
  "status",
  "title",
] as const;

export const workOrderSortBy = z.enum(workOrderSortFields);
export const workOrderSortOrder = z.enum(["asc", "desc"]);
export const workOrderView = z.enum(["all", "reports", "jobs"]);

const textFilter = (limit: number) =>
  z
    .preprocess(
      (value) =>
        typeof value === "number" || typeof value === "boolean"
          ? String(value)
          : value,
      z.string().trim().min(1).max(limit),
    )
    .optional()
    .catch(undefined);

export const workOrderSearchSchema = z.object({
  view: workOrderView.optional().catch(undefined),
  status: z.enum(workOrderStatuses).optional().catch(undefined),
  priority: z.enum(workOrderPriorities).optional().catch(undefined),
  search: textFilter(254),
  category: textFilter(128),
  assigneeId: z
    .string()
    .trim()
    .pipe(z.uuid())
    .transform((value) => value.toLowerCase())
    .optional()
    .catch(undefined),
  nodeId: textFilter(128),
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  sortBy: workOrderSortBy.optional().catch(undefined),
  sortOrder: workOrderSortOrder.optional().catch(undefined),
  page: z.number().int().min(1).max(2_147_483_647).optional().catch(undefined),
});

export type WorkOrderSearch = z.output<typeof workOrderSearchSchema>;
export type WorkOrderSortField = z.output<typeof workOrderSortBy>;
export type WorkOrderFilters = Omit<WorkOrderSearch, "view"> & {
  reporterId?: string;
};

export const defaultWorkOrderDirection = (field: WorkOrderSortField) =>
  field === "createdAt" ? "desc" : "asc";

export const workOrderListOptions = (
  user: CurrentUser,
  { view, sortBy, sortOrder, page }: WorkOrderSearch,
) => {
  const technician =
    user.role === "our_technician" || user.role === "client_technician";
  const supervisor = isMaintenanceSupervisor(user);
  const views = supervisor
    ? (["all", "jobs", "reports"] as const)
    : technician
      ? (["jobs", "reports", "all"] as const)
      : user.role === "client_user"
        ? (["reports"] as const)
        : (["all", "reports"] as const);
  const field =
    sortBy ??
    (user.role === "dispatcher" || supervisor ? "assignment" : "createdAt");
  return {
    views,
    view: views.find((option) => option === view) ?? views[0],
    sortBy: field,
    sortOrder: sortOrder ?? defaultWorkOrderDirection(field),
    page: page ?? 1,
  };
};
