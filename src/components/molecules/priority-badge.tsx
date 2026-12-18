import { useTranslation } from "react-i18next";
import { StatusBadge } from "@/components/molecules/status-badge";

const priorityTones = {
  low: "neutral",
  medium: "info",
  normal: "info",
  high: "warning",
  urgent: "danger",
} as const;

export const PriorityBadge = ({
  priority,
}: {
  priority: keyof typeof priorityTones;
}) => {
  const { t } = useTranslation("common");
  return (
    <StatusBadge tone={priorityTones[priority]}>
      {t(`priority.${priority}`)}
    </StatusBadge>
  );
};
