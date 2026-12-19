import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { StatusBadge } from "@/components/molecules/status-badge";
import { usePendingRegistrationCount } from "@/features/registration/api/use-registration-review";

export const RegistrationNavigation = ({
  className,
}: {
  className: string;
}) => {
  const { t } = useTranslation("registration");
  const count = usePendingRegistrationCount();

  return (
    <Link
      to="/admin/registrations"
      aria-label={
        count === undefined ? undefined : t("review.navigationCount", { count })
      }
      className={`${className} justify-between gap-2`}
    >
      {t("review.title")}
      {count !== undefined ? (
        <StatusBadge tone="info">{count}</StatusBadge>
      ) : null}
    </Link>
  );
};
