import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { useAuth } from "@/features/auth/auth-context";
import {
  categoriesSchema,
  itemTypeSchema,
  itemTypesSchema,
  type ItemType,
} from "@/features/catalog/catalog-model";
import {
  onAccessTokenChange,
  parseApiResponse,
  propertyApi,
  sessionMaintenanceMode,
} from "@/lib/api-client";

const itemTypesKey = ["catalog", "item-types"] as const;

type ItemTypeAction =
  | { type: "create"; body: Pick<ItemType, "category" | "name"> }
  | { type: "rename"; id: string; body: Pick<ItemType, "name"> }
  | { type: "deactivate"; id: string };

export const useCatalogCategories = (enabled = true) => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["catalog", "categories"],
    enabled: Boolean(user) && enabled,
    queryFn: async ({ signal }) =>
      parseApiResponse(
        categoriesSchema,
        await propertyApi("catalog/categories", { signal }),
      ),
  });
};

export const useCatalog = () => {
  const { user } = useAuth();
  const categories = useCatalogCategories();
  const itemTypes = useQuery({
    queryKey: [...itemTypesKey, user?.orgId ?? null],
    enabled: Boolean(user),
    queryFn: async ({ signal }) =>
      parseApiResponse(
        itemTypesSchema,
        await propertyApi("catalog/item-types", { signal }),
      ),
  });
  return { categories, itemTypes };
};

export const useCanCreateCustomType = () => {
  const { user } = useAuth();
  const mode = useSyncExternalStore(
    onAccessTokenChange,
    sessionMaintenanceMode,
  );
  return (
    user?.role === "client_admin" && Boolean(user.orgId) && mode === "self"
  );
};

export const useItemTypeAction = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: ItemTypeAction) => {
      const create = action.type === "create";
      const body =
        action.type === "deactivate" ? { active: false } : action.body;
      const path = create
        ? "catalog/item-types"
        : "catalog/item-types/" + action.id;
      return parseApiResponse(
        itemTypeSchema,
        await propertyApi(path, {
          method: create ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
        create ? 201 : 200,
      );
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: itemTypesKey }),
  });
};
