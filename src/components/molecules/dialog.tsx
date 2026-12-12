import {
  useEffect,
  useId,
  useRef,
  type PropsWithChildren,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";

type DialogProps = PropsWithChildren<{
  open: boolean;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  dismissible?: boolean;
  onClose: () => void;
}>;

export function Dialog({
  open,
  title,
  description,
  actions,
  dismissible = true,
  onClose,
  children,
}: DialogProps) {
  const { t } = useTranslation("common");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;

    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description != null ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
      onClose={() => {
        if (open && !dialogRef.current?.open) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 text-slate-950 shadow-lg backdrop:bg-slate-950/50"
    >
      <h2 id={titleId} className="text-lg font-semibold tracking-tight">
        {title}
      </h2>
      {description != null && (
        <div id={descriptionId} className="mt-2 text-sm text-slate-700">
          {description}
        </div>
      )}
      {children && <div className="mt-4">{children}</div>}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        {actions ?? (
          <Button variant="secondary" disabled={!dismissible} onClick={onClose}>
            {t("dialog.close")}
          </Button>
        )}
      </div>
    </dialog>
  );
}
