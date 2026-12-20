import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { WorkOrderFilters } from "@/features/work-orders/work-order-list";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { canSchedule } from "@/features/auth/roles";
import {
  dispatchNoticesSchema,
  sharedWorkOrdersSchema,
  suggestedTechniciansSchema,
  workOrderDetailSchema,
  workOrderPageSchema,
  type TechnicianStatus,
  type WorkOrderDetail,
} from "@/features/work-orders/work-order-model";
import { ApiError, maintenanceApi, parseApiResponse } from "@/lib/api-client";
import { listPageSize } from "@/lib/page-schema";

export const workOrderListKey = ["work-orders", "list"] as const;
export const sharedWorkOrderKey = ["work-orders", "shared"] as const;
const dispatchNoticesKey = ["work-orders", "dispatch-notices"] as const;
const detailKey = (id: string) => ["work-orders", "detail", id] as const;

export const useWorkOrders = (filters: WorkOrderFilters) =>
  useQuery({
    queryKey: [...workOrderListKey, filters],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ pageSize: String(listPageSize) });
      for (const [key, value] of Object.entries(filters)) {
        if (value !== undefined) params.set(key, String(value));
      }
      return parseApiResponse(
        workOrderPageSchema,
        await maintenanceApi(`work-orders?${params}`, { signal }),
      );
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
  | { type: "status"; status: TechnicianStatus }
  | { type: "reopen" | "cancel"; reason: string }
  | { type: "logs"; minutes: number; note: string }
  | { type: "parts"; name: string; quantity: number; unitPrice: number }
  | { type: "attachments"; kind: Exclude<PhotoKind, "report">; file: File };

export const useWorkOrderAction = (id: string) => {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: detailKey(id) }),
      queryClient.invalidateQueries({ queryKey: workOrderListKey }),
      queryClient.invalidateQueries({ queryKey: sharedWorkOrderKey }),
      queryClient.invalidateQueries({ queryKey: dispatchNoticesKey }),
    ]);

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
    onSuccess: refresh,
    onError: (error) => {
      if (
        error instanceof ApiError &&
        [403, 404, 409, 422].includes(error.statusCode)
      ) {
        return refresh();
      }
    },
  });
};
