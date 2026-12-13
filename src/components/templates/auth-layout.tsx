import { Outlet } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/molecules/language-switcher";

export const AuthLayout = ({ wide = false }: { wide?: boolean } = {}) => {
  const { t } = useTranslation("common");

  return (
    <main className="grid min-h-dvh place-items-center bg-slate-100 p-4 text-slate-950">
      <div
        className={
          (wide ? "max-w-2xl" : "max-w-sm") +
          " w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
        }
      >
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-blue-800">{t("appName")}</p>
          <LanguageSwitcher />
        </div>
        <Outlet />
      </div>
    </main>
  );
};
