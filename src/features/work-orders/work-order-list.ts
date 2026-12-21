import { z } from "zod";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { isMaintenanceSupervisor } from "@/features/auth/roles";
import {
  isOverdueWorkOrder,
  openWorkOrderStatuses,
  workOrderPriorities,
  workOrderStatuses,
  type WorkOrder,
} from "@/features/work-orders/work-order-model";

export const workOrderSortFields = [
  "createdAt",
  "assignment",
  "dueAt",
  "number",
  "priority",
  "status",
  "title",
  "elapsedMinutes",
] as const;

export const workOrderSortBy = z.enum(workOrderSortFields);
export const workOrderSortOrder = z.enum(["asc", "desc"]);
export const workOrderView = z.enum(["all", "reports", "jobs"]);
export const workOrderMode = z.enum(["managed", "self", "all"]);
const attentionFilter = z.enum(["urgent", "overdue"]);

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

const uuid = z
  .string()
  .trim()
  .pipe(z.uuid())
  .transform((id) => id.toLowerCase());
const minutes = z
  .preprocess(
    (value) =>
      typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
    z.number().int().min(0).max(2_147_483_647),
  )
  .optional()
  .catch(undefined);

export const workOrderFiltersSchema = z.object({
  status: z.enum(workOrderStatuses).optional().catch(undefined),
  priority: z.enum(workOrderPriorities).optional().catch(undefined),
  search: textFilter(254),
  category: textFilter(128),
  city: textFilter(128),
  mode: workOrderMode.optional().catch(undefined),
  clientId: uuid.optional().catch(undefined),
  siteRef: uuid.optional().catch(undefined),
  reporterId: uuid.optional().catch(undefined),
  assigneeId: uuid.optional().catch(undefined),
  assigneeIds: z
    .preprocess(
      (value) => (typeof value === "string" ? value.split(",") : value),
      z.array(uuid).min(1).max(50),
    )
    .transform((ids) => [...new Set(ids)].sort())
    .optional()
    .catch(undefined),
  nodeId: textFilter(128),
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  day: z.iso.date().optional().catch(undefined),
  month: z
    .string()
    .regex(/^\d{4}-(?:0[1-9]|1[0-2])$/)
    .optional()
    .catch(undefined),
  year: z.coerce
    .string()
    .regex(/^(?!0000)\d{4}$/)
    .optional()
    .catch(undefined),
  minElapsedMinutes: minutes,
  maxElapsedMinutes: minutes,
  sortBy: workOrderSortBy.optional().catch(undefined),
  sortOrder: workOrderSortOrder.optional().catch(undefined),
  page: z.number().int().min(1).max(2_147_483_647).optional().catch(undefined),
});

export const workOrderSearchSchema = workOrderFiltersSchema.extend({
  view: workOrderView.optional().catch(undefined),
  attention: attentionFilter.optional().catch(undefined),
  fromReports: z.boolean().optional().catch(undefined),
});

export type WorkOrderSearch = z.output<typeof workOrderSearchSchema>;
export type WorkOrderSortField = z.output<typeof workOrderSortBy>;
export type WorkOrderFilters = z.output<typeof workOrderFiltersSchema>;
export type WorkOrderAttention = z.output<typeof attentionFilter>;

export const matchesWorkOrderAttention = (
  order: Pick<WorkOrder, "priority" | "status" | "dueAt">,
  attention: WorkOrderAttention,
  now: number,
) =>
  attention === "overdue"
    ? isOverdueWorkOrder(order, now)
    : order.priority === "urgent" && openWorkOrderStatuses.has(order.status);

export const scopedWorkOrderFilters = (
  user: CurrentUser,
  search: WorkOrderSearch,
): WorkOrderFilters => {
  const filters = workOrderFiltersSchema.parse(search);
  if (user.role.startsWith("client_"))
    return { ...filters, clientId: user.orgId ?? undefined, mode: undefined };
  if (user.role === "platform_admin")
    return { ...filters, mode: filters.mode ?? "managed" };
  return user.role === "dispatcher" ? { ...filters, mode: "managed" } : filters;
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
