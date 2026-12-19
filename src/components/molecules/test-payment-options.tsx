import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import type { TestPaymentOutcome } from "@/features/registration/checkout-model";

export const TestPaymentOptions = ({
  disabled,
  onChoose,
}: {
  disabled: boolean;
  onChoose: (outcome: TestPaymentOutcome) => void;
}) => {
  const { t } = useTranslation("registration");
  if (!import.meta.env.DEV) return null;
  return (
    <div className="space-y-2 rounded-md border border-brand-border bg-brand-ground/50 p-3">
      <p className="text-sm font-semibold">{t("checkout.sandboxLabel")}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={disabled}
          onClick={() => onChoose("success")}
        >
          {t("checkout.testSuccess")}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={disabled}
          onClick={() => onChoose("decline")}
        >
          {t("checkout.testDecline")}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={disabled}
          onClick={() => onChoose("cancel")}
        >
          {t("checkout.testCancel")}
        </Button>
      </div>
    </div>
  );
};
