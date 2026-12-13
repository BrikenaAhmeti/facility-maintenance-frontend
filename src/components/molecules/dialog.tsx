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
  placement?: "center" | "right";
  onClose: () => void;
}>;

export const Dialog = ({
  open,
  title,
  description,
  actions,
  dismissible = true,
  placement = "center",
  onClose,
  children,
}: DialogProps) => {
  const { t } = useTranslation("common");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);
  const titleId = useId();
  const descriptionId = useId();
  const position =
    placement === "right"
      ? "fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-lg sm:rounded-l-xl"
      : "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg rounded-xl";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;

    dialog.showModal();
    return () => {
      closing.current = true;
      dialog.close();
      closing.current = false;
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description != null ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (dismissible) onClose();
      }}
      onClose={() => {
        if (open && !closing.current && dialogRef.current?.open === false) {
          onClose();
        }
      }}
      className={
        position +
        " overflow-y-auto border border-slate-200 bg-white p-6 text-slate-950 shadow-lg backdrop:bg-slate-950/50"
      }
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
};
