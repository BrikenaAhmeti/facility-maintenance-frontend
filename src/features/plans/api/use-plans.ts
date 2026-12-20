import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  citySchema,
  planSchema,
  segmentSchema,
  type City,
  type PlanDraft,
  type PlanMode,
  type Segment,
} from "@/features/plans/plan-model";
import {
  ApiError,
  identityApi,
  identityJson,
  parseApiResponse,
} from "@/lib/api-client";

const versionsKey = ["plans", "versions"] as const;
export const publishedPlansKey = ["plans", "published"] as const;

export const useCities = (enabled = true) =>
  useQuery({
    queryKey: ["cities"],
    enabled,
    queryFn: async ({ signal }) =>
      parseApiResponse(
        z.array(citySchema),
        await identityApi("cities", { auth: false, signal }),
      ),
  });

export const useSegments = () =>
  useQuery({
    queryKey: ["segments"],
    queryFn: async ({ signal }) =>
      parseApiResponse(
        z.array(segmentSchema),
        await identityApi("segments", { auth: false, signal }),
      ),
  });

export const usePlanVersions = () =>
  useQuery({
    queryKey: versionsKey,
    queryFn: async ({ signal }) =>
      parseApiResponse(
        z.array(planSchema),
        await identityApi("plans/versions", { signal }),
      ),
  });

export const usePublishedPlans = (mode: PlanMode, segment: string) =>
  useQuery({
    queryKey: [...publishedPlansKey, mode, segment],
    enabled: Boolean(segment),
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ mode, segment });
      return parseApiResponse(
        z.array(planSchema),
        await identityApi("plans?" + params.toString(), {
          auth: false,
          signal,
        }),
      ).filter(
        (plan) =>
          plan.status === "published" &&
          plan.maintenanceMode === mode &&
          plan.segmentCodes.includes(segment) &&
          plan.billingIntervalMonths === 1 &&
          plan.sitePricing !== null,
      );
    },
  });

type CatalogChange =
  | { catalog: "cities"; body: City; editing: boolean }
  | { catalog: "segments"; body: Segment; editing: boolean };

export const useSavePlanCatalogEntry = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ catalog, body, editing }: CatalogChange) => {
      const { code, ...fields } = body;
      const response = await identityJson(
        editing ? catalog + "/" + code : catalog,
        editing ? "PATCH" : "POST",
        editing ? fields : body,
      );
      return parseApiResponse(
        catalog === "cities" ? citySchema : segmentSchema,
        response,
        editing ? 200 : 201,
      );
    },
    onSuccess: (_, { catalog }) =>
      queryClient.invalidateQueries({ queryKey: [catalog] }),
  });
};

type PlanChange =
  | { type: "save"; draft: PlanDraft; id?: string }
  | { type: "publish" | "archive" | "delete"; id: string };

export const usePlanChange = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (change: PlanChange) => {
      if (change.type === "save") {
        const { id, draft } = change;
        const { code, ...terms } = draft;
        const result = id
          ? await identityJson("plans/" + id, "PATCH", terms)
          : await identityJson("plans", "POST", { code, ...terms });
        return parseApiResponse(planSchema, result, id ? 200 : 201);
      }

      const path = "plans/" + change.id;
      if (change.type === "delete") {
        await identityApi(path, { method: "DELETE" });
        return;
      }

      return parseApiResponse(
        planSchema,
        await identityJson(path + "/" + change.type, "POST"),
      );
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["plans"] }),
    onError: (error) => {
      if (error instanceof ApiError && error.statusCode === 409)
        void queryClient.invalidateQueries({ queryKey: versionsKey });
    },
  });
};
