import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { workOrdersKey } from "@/features/work-orders/api/use-work-orders";
import { workOrderMessagePageSchema } from "@/features/work-orders/work-order-model";
import { ApiError, maintenanceApi, parseApiResponse } from "@/lib/api-client";

const messageKey = (userId: string, orderId: string) =>
  [...workOrdersKey, "messages", userId, orderId] as const;

export const useWorkOrderMessages = (
  userId: string,
  orderId: string,
  page: number,
) =>
  useQuery({
    queryKey: [...messageKey(userId, orderId), page],
    queryFn: async ({ signal }) =>
      parseApiResponse(
        workOrderMessagePageSchema,
        await maintenanceApi(
          `work-orders/${orderId}/messages?page=${page}&pageSize=20`,
          { signal },
        ),
      ),
    refetchInterval: 30_000,
  });

export const usePostWorkOrderMessage = (userId: string, orderId: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (message: { clientMessageId: string; text: string }) =>
      maintenanceApi(`work-orders/${orderId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(message),
      }),
    onSettled: (_result, error) => {
      if (
        !error ||
        (error instanceof ApiError &&
          [403, 404, 409].includes(error.statusCode))
      ) {
        return client.invalidateQueries({
          queryKey: messageKey(userId, orderId),
        });
      }
    },
  });
};
