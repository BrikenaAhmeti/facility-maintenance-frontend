import { createContext, useContext } from "react";
import type { useAuthSession } from "@/features/auth/api/use-auth-session";

export const AuthContext = createContext<ReturnType<
  typeof useAuthSession
> | null>(null);

export const useAuth = () => {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth requires AuthProvider");
  return auth;
};
