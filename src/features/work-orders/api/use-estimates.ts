import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  estimateSchema,
  workOrderEstimateSchema,
  type EstimateDecision,
  type EstimateInput,
} from "@/features/work-orders/estimate-model";
import { ApiError, maintenanceApi, parseApiResponse } from "@/lib/api-client";
import { workOrdersKey } from "./use-work-orders";

const estimateKey = (id: string, userId: string) =>
  [...workOrdersKey, "estimate", id, userId] as const;
const endpoint = (id: string) => `work-orders/${id}/estimate`;

export const useEstimate = (id: string, userId: string) =>
  useQuery({
    queryKey: estimateKey(id, userId),
    refetchOnWindowFocus: true,
    queryFn: async ({ signal }) =>
      parseApiResponse(
        workOrderEstimateSchema,
        await maintenanceApi(endpoint(id), { signal, cache: "no-store" }),
      ),
  });

type EstimateAction =
  | { input: EstimateInput }
  | { revision: number; decision: EstimateDecision; reason?: string };

export const useChangeEstimate = (id: string, userId: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (action: EstimateAction) =>
      parseApiResponse(
        estimateSchema,
        await maintenanceApi(
          "input" in action ? endpoint(id) : endpoint(id) + "/decision",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify("input" in action ? action.input : action),
          },
        ),
      ),
    onSettled: (_data, error) => {
      if (!error || (error instanceof ApiError && error.statusCode === 409))
        return client.invalidateQueries({ queryKey: estimateKey(id, userId) });
    },
  });
};
