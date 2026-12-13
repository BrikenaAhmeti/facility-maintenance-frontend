import { useRef, useState } from "react";
import {
  activateAccount,
  changePassword,
  requestPasswordReset,
  resetPassword,
} from "@/features/auth/api/auth-api";
import { useAuth } from "@/features/auth/auth-context";
import { endSession } from "@/lib/api-client";

export function useAuthAction<Values, Result>(
  action: (values: Values) => Promise<Result>,
) {
  const running = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(values: Values) {
    if (running.current) return { success: false, error: null } as const;

    running.current = true;
    setPending(true);
    setError(null);
    try {
      return { success: true, data: await action(values) } as const;
    } catch (error) {
      setError(() => error);
      return { success: false, error } as const;
    } finally {
      running.current = false;
      setPending(false);
    }
  }

  return { submit, pending, error };
}

export function useActivation() {
  return useAuthAction(activateAccount);
}

export function useForgotPassword() {
  return useAuthAction(requestPasswordReset);
}

export function useResetPassword() {
  const { getUser, signOut } = useAuth();
  return useAuthAction(async (values: Parameters<typeof resetPassword>[0]) => {
    await resetPassword(values);
    if (getUser()?.email.toLowerCase() === values.email.toLowerCase()) {
      await signOut().catch(endSession);
    }
  });
}

export function useChangePassword() {
  const { getUser, signOut } = useAuth();
  return useAuthAction(async (values: Parameters<typeof changePassword>[0]) => {
    const user = getUser();
    await changePassword(values);
    if (user && getUser()?.userId === user.userId) {
      await signOut().catch(endSession);
    }
  });
}
