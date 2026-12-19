import { useTranslation } from "react-i18next";
import { StatusBadge } from "@/components/molecules/status-badge";
import type { RegistrationStatus } from "@/features/registration/registration-model";

const tones = {
  pending_verification: "neutral",
  pending: "warning",
  awaiting_payment: "info",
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
