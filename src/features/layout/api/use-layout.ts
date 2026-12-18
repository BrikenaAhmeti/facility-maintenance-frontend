import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import {
  layoutTreeSchema,
  type LayoutNode,
} from "@/features/layout/layout-model";
import { ApiError, parseApiResponse, propertyApi } from "@/lib/api-client";

const layoutKey = (clientId: string | null) => ["layout", clientId] as const;

type CreateNode = Pick<LayoutNode, "name" | "type"> & {
  address?: string;
  parentId?: string;
};

export type LayoutAction =
  | { type: "create"; body: CreateNode }
  | { type: "rename"; id: string; name: string }
  | { type: "delete"; id: string };

export const useLayoutTree = (clientId: string | null) =>
  useQuery({
    queryKey: layoutKey(clientId),
    enabled: Boolean(clientId),
    queryFn: async ({ signal }) =>
      parseApiResponse(
        layoutTreeSchema,
        await propertyApi("nodes", { signal }),
      ),
  });

export const useLayoutAction = (clientId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (action: LayoutAction) => {
      if (action.type === "delete") {
        await propertyApi("nodes/" + action.id, { method: "DELETE" });
        return;
      }

      const create = action.type === "create";
      await propertyApi(create ? "nodes" : "nodes/" + action.id, {
        method: create ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(create ? action.body : { name: action.name }),
      });
    },
    onSettled: (_data, error) => {
      if (
        !error ||
        (error instanceof ApiError && error.code === "NODE_CHANGE_PENDING")
      ) {
        return queryClient.invalidateQueries({ queryKey: layoutKey(clientId) });
      }
    },
  });
};

export const layoutActionError = (
  t: TFunction<"layout">,
  error: unknown,
  action: LayoutAction["type"],
) => {
  if (!error) return;
  if (error instanceof ApiError) {
    if (error.code === "NODE_NAME_IN_USE") return t("errors.duplicate");
    if (error.code === "NODE_LAYOUT_BUSY") return t("errors.busy");
    if (error.code === "NODE_CHANGE_PENDING") return t("errors.pending");
  }
  return t(`errors.${action}`);
};
