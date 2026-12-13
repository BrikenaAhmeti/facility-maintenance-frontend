import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { StatusBadge } from "@/components/molecules/status-badge";
import { usePendingRegistrationCount } from "@/features/registration/api/use-registration-review";

export const RegistrationNavigation = () => {
  const { t } = useTranslation("registration");
  const count = usePendingRegistrationCount();

  return (
    <Link
      to="/admin/registrations"
      aria-label={
        count === undefined ? undefined : t("review.navigationCount", { count })
      }
      className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 data-[status=active]:bg-blue-50 data-[status=active]:text-blue-800"
    >
      {t("review.title")}
      {count !== undefined ? (
        <StatusBadge tone="info">{count}</StatusBadge>
      ) : null}
    </Link>
  );
};
