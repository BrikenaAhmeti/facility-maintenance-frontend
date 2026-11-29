import { useTranslation } from "react-i18next";

export function DashboardPage() {
  const { t } = useTranslation("common");

  return (
    <h1 className="text-2xl font-semibold tracking-tight">{t("dashboard")}</h1>
  );
}
