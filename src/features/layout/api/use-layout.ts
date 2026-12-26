import {
  skipToken,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { TFunction } from "i18next";
import {
  applyLayoutEdit,
  layoutLimit,
  layoutPathSchema,
  layoutTreeSchema,
  type LayoutEdit,
  type LayoutNode,
} from "@/features/layout/layout-model";
import { ApiError, parseApiResponse, propertyApi } from "@/lib/api-client";

const layoutKey = (clientId: string | null) => ["layout", clientId] as const;

type CreateNode = Pick<LayoutNode, "name" | "type"> & {
  address?: string;
  city?: string;
  parentId?: string;
};

export type LayoutAction =
  | { type: "create"; body: CreateNode }
  | { type: "rename"; id: string; name: string }
  | { type: "delete"; id: string }
  | LayoutEdit;

const writeNode = (path: string, method: "POST" | "PATCH", body: object) =>
  propertyApi(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const changeSaved = (error: unknown) =>
  error instanceof ApiError && error.code === "NODE_CHANGE_PENDING";

export const useLayoutTree = (clientId: string | null, waitForAccess = false) =>
  useQuery({
    queryKey: layoutKey(clientId),
    ...(waitForAccess && {
      retry: (count: number, error: Error) =>
        count < 3 &&
        (!(error instanceof ApiError) ||
          error.statusCode >= 500 ||
          error.statusCode === 0 ||
          error.code === "CLIENT_ACCESS_DENIED"),
    }),
    queryFn: clientId
      ? async ({ signal }) =>
          parseApiResponse(
            layoutTreeSchema,
            await propertyApi(`nodes?${new URLSearchParams({ clientId })}`, {
              signal,
            }),
          )
      : skipToken,
  });

export const useLayoutPath = (clientId: string, nodeId: string) =>
  useQuery({
    queryKey: [...layoutKey(clientId), "path", nodeId],
    queryFn: async ({ signal }) =>
      parseApiResponse(
        layoutPathSchema,
        await propertyApi("nodes/" + nodeId, { signal }),
      ).path,
  });

export const useLayoutAction = (clientId: string) => {
  const queryClient = useQueryClient();
  const queryKey = layoutKey(clientId);
  const pending = useIsMutating({ mutationKey: queryKey, exact: true });

  const mutation = useMutation({
    mutationKey: queryKey,
    mutationFn: (action: LayoutAction) => {
      if (action.type === "create")
        return writeNode("nodes", "POST", action.body);
      const path = "nodes/" + action.id;
      switch (action.type) {
        case "rename":
          return writeNode(path, "PATCH", { name: action.name });
        case "delete":
          return propertyApi(path, { method: "DELETE" });
        case "move":
          return writeNode(path + "/move", "PATCH", {
            parentId: action.parentId,
          });
        case "coverage":
          return writeNode(path + "/coverage", "PATCH", {
            covered: action.covered,
          });
        case "unit":
          return writeNode(path + "/unit", "PATCH", { isUnit: action.isUnit });
      }
    },
    onMutate: async (action) => {
      if (
        action.type !== "move" &&
        action.type !== "coverage" &&
        action.type !== "unit"
      )
        return;
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<LayoutNode[]>(queryKey);
      if (!previous) return;
      const optimistic = queryClient.setQueryData(
        queryKey,
        applyLayoutEdit(previous, action),
      );
      return { previous, optimistic };
    },
    onError: (error, _action, snapshot) => {
      if (
        snapshot &&
        !changeSaved(error) &&
        queryClient.getQueryData(queryKey) === snapshot.optimistic
      ) {
        queryClient.setQueryData(queryKey, snapshot.previous);
      }
    },
    onSettled: (_data, error) => {
      if (!error || changeSaved(error)) {
        return queryClient.invalidateQueries({ queryKey });
      }
    },
  });
  return { ...mutation, isPending: mutation.isPending || pending > 0 };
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
    if (error.code === "NODE_MOVE_CYCLE") return t("errors.cycle");
    if (error.code === "NODE_ADDRESS_REQUIRED") return t("moveRequiresAddress");
    if (error.code === "NODE_CHANGE_PENDING") return t("errors.pending");
    if (error.code === "NODE_PAID_SITE_REQUIRED") return t("errors.paidSite");
    if (error.code === "NODE_SITE_IN_USE") return t("errors.siteInUse");
    if (error.code === "NODE_SITE_AMBIGUOUS") return t("errors.siteAmbiguous");
    if (error.code === "CLIENT_PLAN_REQUIRED") return t("errors.planRequired");
    if (error.code === "CLIENT_PLAN_UNAVAILABLE")
      return t("errors.planUnavailable");
    if (error.code === "NODE_SHARED_ONLY") return t("errors.sharedOnly");
    if (error.code === "NODE_HAS_OPEN_WORK_ORDERS")
      return t("errors.openWorkOrders");
    const limit = layoutLimit(error.details);
    switch (error.code) {
      case "NODE_LIMIT_REACHED":
        return limit === undefined
          ? t("errors.planLimit")
          : t("errors.nodeLimit", { limit });
      case "NODE_SITE_LIMIT_REACHED":
        return limit === undefined
          ? t("errors.planLimit")
          : t("errors.siteNodeLimit", { limit });
      case "NODE_COVERED_UNIT_LIMIT_REACHED":
        return limit === undefined
          ? t("errors.planLimit")
          : t("errors.coveredUnitLimit", { limit });
    }
  }
  return t(`errors.${action}`);
};
