import { useTranslation } from "react-i18next";
import { useAuth } from "@/features/auth/auth-context";
import { roleHomes, roleLabels } from "@/features/auth/roles";

export function DashboardPage() {
  const { t } = useTranslation("common");
  const { user } = useAuth();

  return (
    <h1 className="text-2xl font-semibold tracking-tight">
      {t(user ? roleLabels[roleHomes[user.role]] : "dashboard")}
    </h1>
  );
}
