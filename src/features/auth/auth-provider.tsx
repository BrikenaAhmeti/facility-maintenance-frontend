import type { PropsWithChildren } from "react";
import { useAuthSession } from "@/features/auth/api/use-auth-session";
import { AuthContext } from "@/features/auth/auth-context";

export const AuthProvider = ({ children }: PropsWithChildren) => {
  const auth = useAuthSession();
  return <AuthContext value={auth}>{children}</AuthContext>;
};
