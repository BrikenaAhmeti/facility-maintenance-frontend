import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Dialog } from "@/components/molecules/dialog";

type ConfirmDialogProps = {
  open: boolean;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  error?: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export const ConfirmDialog = ({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  pending = false,
  error,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) => {
  const { t } = useTranslation("common");

  return (
    <Dialog
      open={open}
      title={title}
      description={description}
      dismissible={!pending}
      onClose={onCancel}
      actions={
        <>
          <Button variant="secondary" disabled={pending} onClick={onCancel}>
            {t("dialog.cancel")}
          </Button>
          <Button
            variant={destructive ? "danger" : "primary"}
            loading={pending}
            onClick={onConfirm}
          >
            {confirmLabel ?? t("dialog.confirm")}
          </Button>
        </>
      }
    >
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
};
