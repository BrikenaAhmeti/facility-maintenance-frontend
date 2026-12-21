import { useQuery } from "@tanstack/react-query";
import {
  activityDay,
  activityPageSchema,
  matchesActivity,
  type ActivityFilters,
  type ActivityRecord,
} from "@/features/activity/activity-model";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { notificationsApi, parseApiResponse } from "@/lib/api-client";
import { listPageSize } from "@/lib/page-schema";

const readActivityPage = async (
  clientId: string | undefined,
  page: number,
  pageSize: number,
  signal: AbortSignal,
) => {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  if (clientId) params.set("clientId", clientId);
  return parseApiResponse(
    activityPageSchema.refine(
      ({ data }) =>
        !clientId || data.every((record) => record.clientId === clientId),
    ),
    await notificationsApi(`audit-logs?${params}`, {
      signal,
      cache: "no-store",
    }),
  );
};

export const useActivity = (
  user: CurrentUser,
  clientId: string | undefined,
  page: number,
  filters: ActivityFilters,
  enabled: boolean,
) => {
  const filtered = Object.values(filters).some(Boolean);
  return useQuery({
    queryKey: [
      "activity",
      user.userId,
      user.role,
      user.orgId,
      clientId,
      filtered ? filters : page,
    ],
    enabled,
    refetchOnWindowFocus: true,
    queryFn: async ({ signal }) => {
      if (!filtered)
        return readActivityPage(clientId, page, listPageSize, signal);

      const matches = new Map<string, ActivityRecord>();
      let lastPage = 1;
      for (let current = 1; current <= lastPage; current += 1) {
        const chunk = await readActivityPage(clientId, current, 100, signal);
        lastPage =
          current === 1
            ? chunk.meta.totalPages
            : Math.min(lastPage, chunk.meta.totalPages);
        for (const entry of chunk.data) {
          if (matchesActivity(entry, filters))
            matches.set(entry.eventId, entry);
        }
        const oldest = chunk.data.at(-1);
        if (
          !oldest ||
          (filters.from && activityDay(oldest.occurredAt) < filters.from)
        )
          break;
      }
      return {
        data: [...matches.values()],
        meta: {
          page: 1,
          pageSize: listPageSize,
          total: matches.size,
          totalPages: Math.ceil(matches.size / listPageSize),
        },
      };
    },
    select: filtered
      ? ({ data, meta }) => ({
          data: data.slice((page - 1) * listPageSize, page * listPageSize),
          meta: { ...meta, page },
        })
      : undefined,
  });
};
