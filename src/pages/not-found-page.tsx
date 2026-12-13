import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/features/auth/auth-context";
import { roleHomes } from "@/features/auth/roles";

export const NotFoundPage = () => {
  const { t } = useTranslation(["common", "auth"]);
  const { user } = useAuth();

  return (
    <main className="grid min-h-dvh place-items-center bg-slate-50 p-4 text-slate-950">
      <div className="space-y-4 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("notFoundTitle")}
        </h1>
        <Link
          to={user ? roleHomes[user.role] : "/login"}
          className="inline-block rounded-sm text-sm font-semibold text-blue-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700"
        >
          {user ? t("goToDashboard") : t("goToSignIn", { ns: "auth" })}
        </Link>
      </div>
    </main>
  );
};
