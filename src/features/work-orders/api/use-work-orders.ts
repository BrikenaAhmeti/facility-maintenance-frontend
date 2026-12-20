import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import type {
  WorkOrderAttention,
  WorkOrderFilters,
} from "@/features/work-orders/work-order-list";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { useAuth } from "@/features/auth/auth-context";
import { canSchedule } from "@/features/auth/roles";
import {
  dispatchNoticesSchema,
  isOverdueWorkOrder,
  openWorkOrderStatuses,
  sharedWorkOrdersSchema,
  suggestedTechniciansSchema,
  workOrderDetailSchema,
  workOrderOffersSchema,
  workOrderPageSchema,
  type TechnicianStatus,
  type WorkOrder,
  type WorkOrderDetail,
} from "@/features/work-orders/work-order-model";
import { ApiError, maintenanceApi, parseApiResponse } from "@/lib/api-client";
import { listPageSize } from "@/lib/page-schema";

export const workOrdersKey = ["work-orders"] as const;
export const workOrderListKey = [...workOrdersKey, "list"] as const;
export const sharedWorkOrderKey = [...workOrdersKey, "shared"] as const;
const dispatchNoticesKey = [...workOrdersKey, "dispatch-notices"] as const;
const offersKey = [...workOrdersKey, "offers"] as const;
const detailKey = (id: string) => [...workOrdersKey, "detail", id] as const;

export const useWorkOrderOffers = (userId: string) =>
  useQuery({
    queryKey: [...offersKey, userId],
    queryFn: async ({ signal }) =>
      parseApiResponse(
        workOrderOffersSchema,
        await maintenanceApi("work-orders/offers", { signal }),
      ),
    refetchInterval: 30_000,
  });

export const workOrderParams = (filters: WorkOrderFilters) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined)
      params.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }
  return params;
};

export const getWorkOrderPage = async (
  filters: WorkOrderFilters,
  signal: AbortSignal,
  pageSize = listPageSize,
) => {
  const params = workOrderParams(filters);
  params.set("pageSize", String(pageSize));
  return parseApiResponse(
    workOrderPageSchema,
    await maintenanceApi(`work-orders?${params}`, { signal }),
  );
};

const getAllWorkOrders = async (
  filters: WorkOrderFilters,
  signal: AbortSignal,
) => {
  const read = (page: number) =>
    getWorkOrderPage({ ...filters, page }, signal, 100);
  const first = await read(1);
  const rows = new Map(first.data.map((order) => [order.id, order]));
  for (let page = 2; page <= first.meta.totalPages; page += 1) {
    const next = await read(page);
    for (const order of next.data) rows.set(order.id, order);
    if (page >= next.meta.totalPages) break;
  }
  return [...rows.values()];
};

export const useWorkOrders = (
  filters: WorkOrderFilters,
  attention?: WorkOrderAttention,
) => {
  const { user } = useAuth();
  return useQuery({
    queryKey: [
      ...workOrderListKey,
      user?.userId,
      user?.role,
      filters,
      attention,
    ],
    queryFn: async ({ signal }) => {
      if (!attention) return getWorkOrderPage(filters, signal);
      const priority = attention === "urgent" ? "urgent" : filters.priority;
      const rows =
        filters.priority && filters.priority !== priority
          ? []
          : await getAllWorkOrders({ ...filters, priority }, signal);
      const now = Date.now();
      const matches = rows.filter((order) =>
        attention === "overdue"
          ? isOverdueWorkOrder(order, now)
          : order.priority === "urgent" &&
            openWorkOrderStatuses.has(order.status),
      );
      const page = filters.page ?? 1;
      const offset = (page - 1) * listPageSize;
      return {
        data: matches.slice(offset, offset + listPageSize),
        meta: {
          page,
          pageSize: listPageSize,
          total: matches.length,
          totalPages: Math.ceil(matches.length / listPageSize),
        },
      };
    },
    refetchInterval: attention === "overdue" ? 30_000 : false,
  });
};

export const useOpenWorkOrders = (
  user: CurrentUser,
  filters: WorkOrderFilters,
  enabled = true,
) =>
  useQuery({
    queryKey: [...workOrdersKey, "open", user.userId, user.role, filters],
    enabled,
    refetchInterval: 30_000,
    queryFn: async ({ signal }) => {
      const groups = await Promise.all(
        [...openWorkOrderStatuses].map((status) =>
          getAllWorkOrders({ ...filters, status }, signal),
        ),
      );
      const orders = new Map<string, WorkOrder>();
      for (const order of groups.flat()) {
        if (openWorkOrderStatuses.has(order.status))
          orders.set(order.id, order);
      }
      return [...orders.values()];
    },
  });

export const useDispatchNotices = (user: CurrentUser) =>
  useQuery({
    queryKey: [...dispatchNoticesKey, user.userId],
    enabled:
      canSchedule(user) ||
      user.role === "our_technician" ||
      user.role === "client_technician",
    refetchInterval: 30_000,
    queryFn: async ({ signal }) =>
      parseApiResponse(
        dispatchNoticesSchema,
        await maintenanceApi("work-orders/dispatch-notices", { signal }),
      ),
  });

export const useWorkOrder = (id: string) =>
  useQuery({
    queryKey: detailKey(id),
    queryFn: async ({ signal }) =>
      parseApiResponse(
        workOrderDetailSchema,
        await maintenanceApi(`work-orders/${id}`, { signal }),
      ),
    refetchInterval: ({ state }) =>
      state.data?.attachments.length ? 4 * 60_000 : false,
  });

export const useSharedWorkOrders = (clientId: string | null) =>
  useQuery({
    queryKey: [...sharedWorkOrderKey, clientId],
    queryFn: clientId
      ? async ({ signal }) =>
          parseApiResponse(
            sharedWorkOrdersSchema,
            await maintenanceApi("work-orders/shared", { signal }),
          )
      : skipToken,
  });

export const useSuggestedTechnicians = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: [...detailKey(id), "suggested-technicians"],
    enabled,
    queryFn: async ({ signal }) =>
      parseApiResponse(
        suggestedTechniciansSchema,
        await maintenanceApi(`work-orders/${id}/suggested-technicians`, {
          signal,
        }),
      ),
  });

type PhotoKind = WorkOrderDetail["attachments"][number]["kind"];

export const uploadWorkOrderPhoto = (
  id: string,
  kind: PhotoKind,
  file: File,
  signal?: AbortSignal,
) => {
  const form = new FormData();
  form.set("kind", kind);
  form.set("file", file);
  return maintenanceApi(`work-orders/${id}/attachments`, {
    method: "POST",
    body: form,
    signal,
  });
};

export type WorkOrderAction =
  | { type: "acknowledge" | "confirm" }
  | { type: "assignment"; assigneeId: string }
  | {
      type: "status";
      status: Extract<TechnicianStatus, "in_progress" | "waiting_parts">;
    }
  | {
      type: "status";
      status: "en_route";
      etaMinMinutes: number;
      etaMaxMinutes: number;
      note: string;
    }
  | { type: "status"; status: "done"; workSummary: string }
  | { type: "reopen" | "cancel"; reason: string }
  | { type: "logs"; minutes: number; note: string }
  | { type: "parts"; name: string; quantity: number; unitPrice: number }
  | { type: "attachments"; kind: Exclude<PhotoKind, "report">; file: File };

const refreshWorkOrders = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: workOrdersKey });

const shouldRefresh = (error: unknown) =>
  error instanceof ApiError && [403, 404, 409, 422].includes(error.statusCode);

export const useClaimWorkOrder = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      maintenanceApi(`work-orders/${id}/claim`, { method: "POST" }),
    onSettled: (_result, error) => {
      if (!error || shouldRefresh(error)) return refreshWorkOrders(queryClient);
    },
  });
};

export const useWorkOrderAction = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: WorkOrderAction) => {
      if (action.type === "attachments") {
        return uploadWorkOrderPhoto(id, action.kind, action.file);
      }
      const { type, ...fields } = action;
      return maintenanceApi(`work-orders/${id}/${type}`, {
        method: type === "assignment" || type === "status" ? "PATCH" : "POST",
        ...(Object.keys(fields).length > 0 && {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(fields),
        }),
      });
    },
    onSettled: (_result, error) => {
      if (!error || shouldRefresh(error)) return refreshWorkOrders(queryClient);
    },
  });
};
