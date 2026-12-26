import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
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
  type SessionEndReason,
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
  const [sessionEndReason, setSessionEndReason] = useState<SessionEndReason>();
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

  useEffect(
    () =>
      onSessionEnded((reason) => {
        setSessionEndReason(reason);
        updateUser(null);
      }),
    [updateUser],
  );

  const observedUser = session.data;
  useEffect(() => {
    if (!observedUser?.orgId) return;

    const controller = new AbortController();
    let checking = false;
    const check = async () => {
      if (checking || document.visibilityState === "hidden") return;
      checking = true;
      try {
        const current = await getCurrentUser({
          signal: controller.signal,
          retryUnauthorized: true,
        });
        if (
          !controller.signal.aborted &&
          (current.role !== observedUser.role ||
            current.orgId !== observedUser.orgId ||
            current.userId !== observedUser.userId ||
            current.mode !== observedUser.mode ||
            current.permissions?.includes("manage_maintenance") !==
              observedUser.permissions?.includes("manage_maintenance"))
        ) {
          updateUser(current);
        }
      } catch {
        return;
      } finally {
        checking = false;
      }
    };
    const checkAccess = () => void check();
    const timer = window.setInterval(checkAccess, 60_000);
    window.addEventListener("focus", checkAccess);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", checkAccess);
    };
  }, [observedUser, updateUser]);

  const getUser = () => {
    return queryClient.getQueryData<CurrentUser | null>(sessionKey) ?? null;
  };

  const signIn = async (credentials: Credentials) => {
    await login(credentials);
    try {
      const user = await getCurrentUser();
      setSessionEndReason(undefined);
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
    suspended: sessionEndReason === "suspended",
    expired: sessionEndReason === "expired",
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
