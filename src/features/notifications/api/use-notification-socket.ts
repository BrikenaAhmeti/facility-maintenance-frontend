import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { inboxKey } from "@/features/notifications/api/use-inbox";
import { workOrdersKey } from "@/features/work-orders/api/use-work-orders";
import {
  accessTokenFor,
  notificationsSocketUrl,
  onAccessTokenChange,
  restoreAccessToken,
} from "@/lib/api-client";

const isInboxUpdate = (data: unknown) => {
  if (typeof data !== "string") return false;
  try {
    const event: unknown = JSON.parse(data);
    return (
      typeof event === "object" &&
      event !== null &&
      "type" in event &&
      event.type === "notifications.updated"
    );
  } catch {
    return false;
  }
};

export const useNotificationSocket = (userId: string) => {
  const client = useQueryClient();
  const token = useSyncExternalStore(onAccessTokenChange, () =>
    accessTokenFor(userId),
  );

  useEffect(() => {
    const url = notificationsSocketUrl();
    if (!url || !token) return;

    let socket: WebSocket | undefined;
    let active = true;
    let retryAfter = 1_000;
    let reconnectTimer: number | undefined;
    let refreshTimer: number | undefined;

    const isCurrent = () => active && accessTokenFor(userId) === token;
    const refresh = () => {
      if (!isCurrent() || refreshTimer !== undefined) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        if (!isCurrent()) return;
        void client.invalidateQueries({ queryKey: [...inboxKey, userId] });
        void client.invalidateQueries({ queryKey: workOrdersKey });
      }, 100);
    };

    const connect = () => {
      if (!isCurrent() || socket || !navigator.onLine) return;
      const connection = new WebSocket(url, [
        "notifications",
        `bearer.${token}`,
      ]);
      socket = connection;
      connection.onopen = () => {
        retryAfter = 1_000;
        refresh();
      };
      connection.onmessage = ({ data }) => {
        if (isInboxUpdate(data)) refresh();
      };
      connection.onclose = ({ code, reason }) => {
        socket = undefined;
        if (!isCurrent()) return;
        if (code === 1008) {
          if (reason === "Access expired")
            void restoreAccessToken().catch(() => undefined);
          else refresh();
          return;
        }
        reconnectTimer = window.setTimeout(connect, retryAfter);
        retryAfter = Math.min(retryAfter * 2, 30_000);
      };
    };

    const online = () => {
      window.clearTimeout(reconnectTimer);
      connect();
      refresh();
    };
    connect();
    window.addEventListener("online", online);
    return () => {
      active = false;
      window.removeEventListener("online", online);
      window.clearTimeout(reconnectTimer);
      window.clearTimeout(refreshTimer);
      socket?.close();
    };
  }, [client, token, userId]);
};
