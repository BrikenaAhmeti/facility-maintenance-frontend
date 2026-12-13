import { useId, type PropsWithChildren } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Dialog } from "@/components/molecules/dialog";

type FormDialogProps = PropsWithChildren<{
  title: string;
  submitLabel: string;
  pending: boolean;
  disabled?: boolean;
  onClose: () => void;
  onSubmit: () => void;
}>;

export const FormDialog = ({
  title,
  submitLabel,
  pending,
  disabled,
  onClose,
  onSubmit,
  children,
}: FormDialogProps) => {
  const { t } = useTranslation("common");
  const formId = useId();
  return (
    <Dialog
      open
      title={title}
      dismissible={!pending}
      onClose={onClose}
      actions={
        <>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            {t("dialog.cancel")}
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={pending}
            disabled={disabled}
          >
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (!pending && !disabled) onSubmit();
        }}
      >
        {children}
      </form>
    </Dialog>
  );
};
