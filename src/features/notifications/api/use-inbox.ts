import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { notificationsApi, parseApiResponse } from "@/lib/api-client";
import { listPageSize, pageSchema } from "@/lib/page-schema";

export const inboxKey = ["notifications"] as const;

const dateTime = z.iso.datetime({ offset: true });
const inboxPage = pageSchema(
  z.object({
    id: z.string(),
    title: z.string(),
    message: z.string(),
    href: z.string().nullish(),
    createdAt: dateTime,
    readAt: dateTime.nullable(),
  }),
);
const unread = z.object({ unreadCount: z.number().int().nonnegative() });

const unreadKey = (userId: string) => [...inboxKey, userId, "unread"] as const;

export const useUnreadNotifications = (userId: string) =>
  useQuery({
    queryKey: unreadKey(userId),
    queryFn: async ({ signal }) =>
      parseApiResponse(
        unread,
        await notificationsApi("notifications/unread-count", { signal }),
      ),
    refetchInterval: 30_000,
  });

export const useInbox = (userId: string, page: number, enabled: boolean) =>
  useQuery({
    queryKey: [...inboxKey, userId, "list", page],
    enabled,
    queryFn: async ({ signal }) =>
      parseApiResponse(
        inboxPage,
        await notificationsApi(
          `notifications?page=${page}&pageSize=${listPageSize}`,
          { signal },
        ),
      ),
  });

export const useReadNotifications = (userId: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id?: string) =>
      parseApiResponse(
        unread,
        await notificationsApi(
          id
            ? `notifications/${encodeURIComponent(id)}/read`
            : "notifications/read-all",
          { method: "PATCH" },
        ),
      ),
    onSuccess: async (value) => {
      client.setQueryData(unreadKey(userId), value);
      await client.invalidateQueries({
        queryKey: [...inboxKey, userId, "list"],
      });
    },
  });
};
