import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  peoplePageSchema,
  type InvitePerson,
  type PersonRole,
} from "@/features/people/people-model";
import {
  ApiError,
  identityApi,
  identityJson,
  parseApiResponse,
  restoreAccessToken,
  sessionMaintenanceMode,
} from "@/lib/api-client";
import { listPageSize } from "@/lib/page-schema";

type PeopleFilters = { page: number; role?: PersonRole; orgId?: string };
type PersonAction =
  | { type: "invite"; body: InvitePerson }
  | { type: "skills"; id: string; skills: string[] }
  | { type: "deactivate" | "resend"; id: string };

const peopleKey = ["people"] as const;
const invitationModeKey = ["client-invitation-mode"] as const;

export const usePeoplePage = (filters: PeopleFilters) => {
  return useQuery({
    queryKey: [...peopleKey, filters],
    queryFn: async ({ signal }) => {
      const { page, role, orgId } = filters;
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(listPageSize),
      });
      if (role) params.set("role", role);
      if (orgId) params.set("orgId", orgId);
      const body = await identityApi("users?" + params.toString(), { signal });
      return parseApiResponse(peoplePageSchema, body);
    },
  });
};

export const useInvitationMode = (enabled: boolean) => {
  return useQuery({
    queryKey: invitationModeKey,
    queryFn: async () => {
      await restoreAccessToken();
      return sessionMaintenanceMode();
    },
    enabled,
    staleTime: 0,
    retry: false,
    refetchOnReconnect: false,
  });
};

export const usePersonAction = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: PersonAction) => {
      switch (action.type) {
        case "invite":
          return identityJson("users/invitations", "POST", action.body);
        case "skills":
          return identityJson("users/" + action.id, "PATCH", {
            skills: action.skills,
          });
        case "deactivate":
          return identityJson("users/" + action.id + "/status", "PATCH", {
            status: "deactivated",
          });
        case "resend":
          return identityJson(
            "users/" + action.id + "/resend-invitation",
            "POST",
          );
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: peopleKey }),
    onError: (error, action) => {
      if (
        action.type === "invite" &&
        action.body.role.startsWith("client_") &&
        error instanceof ApiError &&
        error.statusCode === 403
      ) {
        return queryClient.invalidateQueries({ queryKey: invitationModeKey });
      }
      if (
        action.type === "resend" &&
        error instanceof ApiError &&
        error.statusCode === 409
      ) {
        return queryClient.invalidateQueries({ queryKey: peopleKey });
      }
    },
  });
};
