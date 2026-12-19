import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  clientPageSchema,
  createdClientSchema,
  clientSchema,
  type Client,
  type ClientDetails,
  type CreateClient,
} from "@/features/clients/client-model";
import { identityApi, identityJson, parseApiResponse } from "@/lib/api-client";
import { listPageSize } from "@/lib/page-schema";

type ClientAction =
  | { type: "create"; body: CreateClient }
  | { type: "details"; id: string; body: ClientDetails }
  | { type: "mode"; id: string; body: Pick<Client, "maintenanceMode"> }
  | { type: "status"; id: string; body: Pick<Client, "status"> };

export const clientsKey = ["clients"] as const;

export const useClientPage = (page: number, search: string) => {
  return useQuery({
    queryKey: [...clientsKey, "list", page, search],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(listPageSize),
      });
      if (search) params.set("search", search);
      const body = await identityApi("clients?" + params.toString(), {
        signal,
      });
      return parseApiResponse(clientPageSchema, body);
    },
  });
};

export const useClient = (id: string) => {
  return useQuery({
    queryKey: [...clientsKey, "detail", id],
    queryFn: async ({ signal }) => {
      const body = await identityApi("clients/" + id, { signal });
      return parseApiResponse(clientSchema, body);
    },
  });
};

export const useClientAction = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: ClientAction) => {
      if (action.type === "create") {
        return parseApiResponse(
          createdClientSchema,
          await identityJson("clients", "POST", action.body),
          201,
        );
      }
      const path =
        "clients/" +
        action.id +
        (action.type === "details" ? "" : "/" + action.type);
      return parseApiResponse(
        clientSchema,
        await identityJson(path, "PATCH", action.body),
      );
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: clientsKey }),
  });
};
