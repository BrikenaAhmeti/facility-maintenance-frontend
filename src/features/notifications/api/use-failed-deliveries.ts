import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  failedDeliveryPage,
  failedDeliverySchema,
} from "@/features/notifications/failed-delivery-model";
import { notificationsApi, parseApiResponse } from "@/lib/api-client";
import { listPageSize } from "@/lib/page-schema";

const deliveriesPath = "notifications/dead-letters";
const deliveriesKey = (userId: string) =>
  ["failed-deliveries", userId] as const;

export const useFailedDeliveries = (userId: string, page: number) =>
  useQuery({
    queryKey: [...deliveriesKey(userId), page],
    queryFn: async ({ signal }) => {
      const filters = new URLSearchParams({
        page: String(page),
        pageSize: String(listPageSize),
      });
      return parseApiResponse(
        failedDeliveryPage,
        await notificationsApi(deliveriesPath + "?" + filters, {
          signal,
          cache: "no-store",
        }),
      );
    },
    refetchInterval: ({ state }) =>
      !state.error &&
      state.data?.data.some(({ status }) => status === "retrying")
        ? 2_000
        : false,
  });

export const useRetryDelivery = (userId: string) => {
  const client = useQueryClient();
  const queryKey = deliveriesKey(userId);
  return useMutation({
    mutationFn: async (id: string) =>
      parseApiResponse(
        failedDeliverySchema,
        await notificationsApi(
          `${deliveriesPath}/${encodeURIComponent(id)}/retry`,
          {
            method: "POST",
          },
        ),
        202,
      ),
    onSuccess: (delivery) => {
      client.setQueriesData<ReturnType<typeof failedDeliveryPage.parse>>(
        { queryKey },
        (page) =>
          page && {
            ...page,
            data: page.data.map((entry) =>
              entry.id === delivery.id ? delivery : entry,
            ),
          },
      );
    },
    onSettled: () => client.invalidateQueries({ queryKey }),
  });
};
