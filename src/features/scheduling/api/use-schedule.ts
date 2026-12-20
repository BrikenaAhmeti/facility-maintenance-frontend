import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  scheduleSchema,
  type Absence,
  type Shift,
} from "@/features/scheduling/schedule-model";
import { maintenanceApi, parseApiResponse } from "@/lib/api-client";

type ScheduleAction =
  | { type: "saveShift"; id?: string; body: Shift }
  | { type: "removeShift"; id: string }
  | { type: "absence"; body: Absence; absent: boolean }
  | { type: "substitute"; id: string; date: string; technicianId?: string }
  | { type: "notify"; enabled: boolean };

const scheduleKey = ["schedule"] as const;

export const useSchedule = (
  weekStart: string | undefined,
  orgId: string | null,
) =>
  useQuery({
    queryKey: [...scheduleKey, orgId, weekStart],
    queryFn: async ({ signal }) =>
      parseApiResponse(
        scheduleSchema,
        await maintenanceApi(
          weekStart
            ? "schedules?weekStart=" + encodeURIComponent(weekStart)
            : "schedules",
          { signal },
        ),
      ),
  });

export const useScheduleAction = () => {
  const queryClient = useQueryClient();
  const send = (path: string, method: string, body?: object) =>
    maintenanceApi<void>("schedules/" + path, {
      method,
      ...(body && {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
  return useMutation({
    mutationFn: (action: ScheduleAction) => {
      switch (action.type) {
        case "saveShift":
          return action.id
            ? send("shifts/" + action.id, "PUT", action.body)
            : send("shifts", "POST", action.body);
        case "removeShift":
          return send("shifts/" + action.id, "DELETE");
        case "absence":
          return send(
            `absences/${action.body.technicianId}/${action.body.date}`,
            action.absent ? "PUT" : "DELETE",
          );
        case "substitute":
          return send(
            `shifts/${action.id}/substitutions/${action.date}`,
            action.technicianId ? "PUT" : "DELETE",
            action.technicianId
              ? { technicianId: action.technicianId }
              : undefined,
          );
        case "notify":
          return send("settings", "PATCH", {
            notifyAllQualified: action.enabled,
          });
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: scheduleKey }),
  });
};
