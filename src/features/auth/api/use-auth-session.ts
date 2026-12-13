import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import {
  getCurrentUser,
  login,
  logout,
  updateProfile,
  type Credentials,
  type CurrentUser,
  type ProfileUpdate,
} from "@/features/auth/api/auth-api";
import {
  ApiError,
  endSession,
  onSessionEnded,
  restoreAccessToken,
  setAccessToken,
} from "@/lib/api-client";
import { i18n } from "@/lib/i18n";

const sessionKey = ["current-user"] as const;

const restoreSession = async () => {
  try {
    await restoreAccessToken();
    return await getCurrentUser();
  } catch (error) {
    setAccessToken(null);
    if (error instanceof ApiError && [401, 403].includes(error.statusCode)) {
      return null;
    }
    throw error;
  }
};

export const useAuthSession = () => {
  const queryClient = useQueryClient();
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: restoreSession,
    staleTime: Infinity,
    retry: false,
    networkMode: "always",
    refetchOnReconnect: false,
  });

  const updateUser = useCallback(
    (user: CurrentUser | null) => {
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== sessionKey[0],
      });
      queryClient.getMutationCache().clear();
      queryClient.setQueryData(sessionKey, user);
    },
    [queryClient],
  );

  useEffect(() => onSessionEnded(() => updateUser(null)), [updateUser]);

  const getUser = () => {
    return queryClient.getQueryData<CurrentUser | null>(sessionKey) ?? null;
  };

  const signIn = async (credentials: Credentials) => {
    await login(credentials);
    try {
      const user = await getCurrentUser();
      updateUser(user);
      return user;
    } catch (error) {
      await logout().catch(endSession);
      throw error;
    }
  };

  const saveProfile = async (profile: ProfileUpdate) => {
    const previous = getUser();
    const user = await updateProfile(profile);
    if (previous?.userId === user.userId && getUser() === previous) {
      queryClient.setQueryData(sessionKey, user);
      await i18n.changeLanguage(user.language);
    }
    return user;
  };

  return {
    user: session.data ?? null,
    getUser,
    isLoading:
      session.isPending || (session.isFetching && session.data === undefined),
    error: session.error,
    retry: session.refetch,
    signIn,
    signOut: logout,
    saveProfile,
  };
};
