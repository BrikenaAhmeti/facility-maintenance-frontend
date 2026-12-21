import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import {
  preventiveVisitSchema,
  preventiveVisitsSchema,
  type PreventiveVisitChange,
} from "@/features/scheduling/preventive-model";
import { maintenanceApi, parseApiResponse } from "@/lib/api-client";

const preventiveKey = ["preventive-visits"] as const;
const path = "schedules/preventive";

export const usePreventiveVisits = (user: CurrentUser, clientId?: string) =>
  useQuery({
    queryKey: [...preventiveKey, user.userId, user.role, user.orgId, clientId],
    queryFn: async ({ signal }) =>
      parseApiResponse(
        preventiveVisitsSchema.refine(
          (visits) =>
            !clientId || visits.every((visit) => visit.clientId === clientId),
        ),
        await maintenanceApi(
          clientId ? path + "?" + new URLSearchParams({ clientId }) : path,
          { signal, cache: "no-store" },
        ),
      ),
  });

export const useChangePreventiveVisit = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (change: PreventiveVisitChange) =>
      parseApiResponse(
        preventiveVisitSchema,
        await maintenanceApi(
          change.type === "create" ? path : `${path}/${change.id}`,
          {
            method: change.type === "create" ? "POST" : "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(change.body),
          },
        ),
        change.type === "create" ? 201 : 200,
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: preventiveKey }),
  });
};
