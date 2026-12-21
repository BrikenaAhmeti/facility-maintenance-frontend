import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  subscriptionChangeSchema,
  type SubscriptionChange,
  type SubscriptionChangeInput,
} from "@/features/billing/subscription-change-model";
import {
  ApiError,
  identityApi,
  identityJson,
  parseApiResponse,
} from "@/lib/api-client";
import { billingKey } from "./use-billing";

const path = (id: string) => `subscriptions/${id}/changes`;
const key = (id: string, changeId?: string) =>
  [...billingKey, "changes", id, changeId] as const;

export const useSubscriptionChange = (id: string, changeId?: string) =>
  useQuery<SubscriptionChange>({
    queryKey: key(id, changeId),
    enabled: Boolean(changeId),
    refetchOnWindowFocus: true,
    refetchInterval: ({ state }) =>
      state.data?.state === "scheduled" ||
      state.data?.state === "awaiting_payment"
        ? 60_000
        : false,
    queryFn: async ({ signal }) =>
      parseApiResponse(
        subscriptionChangeSchema,
        await identityApi(`${path(id)}/${changeId}`, {
          signal,
          cache: "no-store",
        }),
      ),
  });

export const useQuoteSubscriptionChange = (id: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: SubscriptionChangeInput) =>
      parseApiResponse(
        subscriptionChangeSchema,
        await identityJson(path(id) + "/quote", "POST", input),
        201,
      ),
    onSuccess: (change) => client.setQueryData(key(id, change.id), change),
  });
};

export const useAcceptSubscriptionChange = (id: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (changeId: string) =>
      parseApiResponse(
        subscriptionChangeSchema,
        await identityJson(`${path(id)}/${changeId}/accept`, "POST"),
      ),
    onSettled: (change, error) => {
      if (change) client.setQueryData(key(id, change.id), change);
      if (change || (error instanceof ApiError && error.statusCode === 409))
        return client.invalidateQueries({ queryKey: billingKey });
    },
  });
};
