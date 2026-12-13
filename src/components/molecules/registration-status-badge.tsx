import { useTranslation } from "react-i18next";
import { StatusBadge } from "@/components/molecules/status-badge";
import type { RegistrationStatus } from "@/features/registration/registration-model";

const tones = {
  pending_verification: "neutral",
  pending: "warning",
  approved: "success",
  rejected: "danger",
} as const;

export const RegistrationStatusBadge = ({
  status,
}: {
  status: RegistrationStatus;
}) => {
  const { t } = useTranslation("registration");
  return (
    <StatusBadge tone={tones[status]}>{t(`statuses.${status}`)}</StatusBadge>
  );
};
