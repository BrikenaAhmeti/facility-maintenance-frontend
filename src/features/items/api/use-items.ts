import {
  skipToken,
  useIsMutating,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { itemsSchema, type Item } from "@/features/items/item-model";
import { layoutLimit } from "@/features/layout/layout-model";
import { ApiError, parseApiResponse, propertyApi } from "@/lib/api-client";

const nodeItemsKey = (clientId: string | null, nodeId: string | undefined) =>
  ["items", clientId, nodeId] as const;
const nodeItemsPath = (nodeId: string) => "nodes/" + nodeId + "/items";

export type ItemAction =
  | { type: "add"; itemTypeId: string; quantity: number }
  | { type: "rename"; id: string; name: string }
  | { type: "remove"; id: string };

export const useNodeItems = (clientId: string | null, nodeId?: string) =>
  useQuery({
    queryKey: nodeItemsKey(clientId, nodeId),
    queryFn:
      clientId && nodeId
        ? async ({ signal }) =>
            parseApiResponse(
              itemsSchema,
              await propertyApi(nodeItemsPath(nodeId), { signal }),
            )
        : skipToken,
  });

export const useItemAction = (clientId: string, nodeId: string) => {
  const queryClient = useQueryClient();
  const queryKey = nodeItemsKey(clientId, nodeId);
  const pending = useIsMutating({ mutationKey: queryKey, exact: true });
  const mutation = useMutation({
    mutationKey: queryKey,
    mutationFn: (action: ItemAction) => {
      if (action.type === "remove")
        return propertyApi("items/" + action.id, { method: "DELETE" });

      const adding = action.type === "add";
      const body = adding
        ? { itemTypeId: action.itemTypeId, quantity: action.quantity }
        : { name: action.name };
      return propertyApi(
        adding ? nodeItemsPath(nodeId) : "items/" + action.id,
        {
          method: adding ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey, exact: true }),
  });
  return { ...mutation, isPending: mutation.isPending || pending > 0 };
};

const readQrImage = async (response: Response) => {
  const mimeType = response.headers
    .get("Content-Type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  const svg = (await response.text()).trim();
  if (mimeType !== "image/svg+xml" || !svg.startsWith("<svg"))
    throw new Error("Invalid QR image");
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
};

export const useItemQrImages = (clientId: string, items: Item[]) =>
  useQueries({
    queries: items.map(({ id }) => ({
      queryKey: ["item-qr", clientId, id],
      queryFn: ({ signal }) =>
        propertyApi("items/" + id + "/qr", {
          headers: { Accept: "image/svg+xml" },
          readResponse: readQrImage,
          signal,
        }),
    })),
  });

export const itemActionError = (
  t: TFunction<"layout">,
  error: unknown,
  type: ItemAction["type"],
) => {
  if (!error) return;
  if (error instanceof ApiError) {
    if (error.code === "NODE_LAYOUT_BUSY") return t("errors.busy");
    if (error.code === "CATALOG_CUSTOM_NOT_ALLOWED")
      return t("items.errors.customType");
    if (error.code === "ITEM_EVENT_PENDING") return t("items.errors.pending");
    if (error.code === "ITEM_AC_LIMIT_REACHED") {
      const limit = layoutLimit(error.details);
      return limit === undefined
        ? t("errors.planLimit")
        : t("items.errors.acLimit", { limit });
    }
  }
  return t(`items.errors.${type}`);
};
