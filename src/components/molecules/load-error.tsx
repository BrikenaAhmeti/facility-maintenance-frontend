import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";

export const LoadError = ({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) => {
  const { t } = useTranslation("management");
  return (
    <div className="grid justify-items-start gap-3">
      <p role="alert" className="text-sm text-red-700">
        {message}
      </p>
      <Button variant="secondary" onClick={onRetry}>
        {t("actions.retry")}
      </Button>
    </div>
  );
};
