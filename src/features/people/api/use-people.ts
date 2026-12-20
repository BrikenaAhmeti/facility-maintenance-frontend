import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { useCatalogCategories } from "@/features/catalog/api/use-catalog";
import { catalogName } from "@/features/catalog/catalog-model";
import {
  peoplePageSchema,
  type InvitePerson,
  type Person,
  type PersonRole,
  type TeamDetails,
  type TeamOptions,
} from "@/features/people/people-model";
import { useCities } from "@/features/plans/api/use-plans";
import { catalogLabel } from "@/features/plans/plan-model";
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
  | { type: "teamDetails"; id: string; body: Partial<TeamDetails> }
  | { type: "supervisor"; id: string; granted: boolean }
  | { type: "deactivate" | "resend"; id: string };

const peopleKey = ["people"] as const;
const invitationModeKey = ["client-invitation-mode"] as const;
const clientUsersKey = (clientId: string) =>
  [...peopleKey, "client-users", clientId] as const;

const getPeoplePage = async (
  { page, role, orgId }: PeopleFilters,
  signal: AbortSignal,
  pageSize = listPageSize,
) => {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  if (role) params.set("role", role);
  if (orgId) params.set("orgId", orgId);
  return parseApiResponse(
    peoplePageSchema,
    await identityApi("users?" + params.toString(), { signal }),
  );
};

const getAllPeople = async (
  role: PersonRole | undefined,
  signal: AbortSignal,
) => {
  const read = (page: number) => getPeoplePage({ page, role }, signal, 100);
  const first = await read(1);
  const people = new Map(first.data.map((person) => [person.userId, person]));
  for (let page = 2; page <= first.meta.totalPages; page += 1) {
    for (const person of (await read(page)).data)
      people.set(person.userId, person);
  }
  return [...people.values()];
};

export const usePeopleDirectory = (user: CurrentUser) =>
  useQuery({
    queryKey: [...peopleKey, "directory", user.userId, user.orgId],
    queryFn: async ({ signal }) => {
      const people = await getAllPeople(undefined, signal);
      return user.orgId
        ? people.filter(({ orgId }) => orgId === user.orgId)
        : people;
    },
  });

export const usePeoplePage = (filters: PeopleFilters) =>
  useQuery({
    queryKey: [...peopleKey, filters],
    queryFn: ({ signal }) => getPeoplePage(filters, signal),
  });

export const useTeamOptions = (enabled = true): TeamOptions => {
  const { i18n } = useTranslation();
  const cities = useCities(enabled);
  const skills = useCatalogCategories(enabled);
  return {
    cities: (cities.data ?? []).map((city) => ({
      code: city.code,
      name: catalogLabel(city, i18n.resolvedLanguage),
    })),
    skills: (skills.data ?? []).map((category) => ({
      code: category.code,
      name: catalogName(category, i18n.resolvedLanguage),
    })),
  };
};

export const useClientUsers = (clientId: string) =>
  useQuery({
    queryKey: clientUsersKey(clientId),
    queryFn: async ({ signal }) =>
      (await getAllPeople("client_user", signal)).filter(
        (person) => person.role === "client_user" && person.orgId === clientId,
      ),
  });

export const useTechnicianDirectory = (roles: readonly PersonRole[]) =>
  useQuery({
    queryKey: [...peopleKey, "technicians", roles],
    enabled: roles.length > 0,
    queryFn: async ({ signal }) =>
      (
        await Promise.all(roles.map((role) => getAllPeople(role, signal)))
      ).flat(),
  });

export const useIsUpdatingUserUnits = (clientId: string) =>
  useIsMutating({ mutationKey: clientUsersKey(clientId), exact: true }) > 0;

export const useUserUnitAction = (clientId: string) => {
  const queryClient = useQueryClient();
  const queryKey = clientUsersKey(clientId);

  return useMutation({
    mutationKey: queryKey,
    mutationFn: ({ userId, unitIds }: Pick<Person, "userId" | "unitIds">) =>
      identityJson("users/" + userId, "PATCH", { unitIds }),
    onMutate: async ({ userId, unitIds }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<Person[]>(queryKey);
      if (!previous) return;
      const optimistic = queryClient.setQueryData(
        queryKey,
        previous.map((person) =>
          person.userId === userId ? { ...person, unitIds } : person,
        ),
      );
      return { previous, optimistic };
    },
    onError: (_error, _action, snapshot) => {
      if (
        snapshot &&
        queryClient.getQueryData(queryKey) === snapshot.optimistic
      ) {
        queryClient.setQueryData(queryKey, snapshot.previous);
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: peopleKey }),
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
        case "teamDetails":
          return identityJson("users/" + action.id, "PATCH", action.body);
        case "supervisor":
          return identityJson(
            "users/" + action.id + "/permissions/manage-maintenance",
            "PATCH",
            {
              granted: action.granted,
            },
          );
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
