import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { LoadError } from "@/components/molecules/load-error";
import {
  AddPartDialog,
  AssignTechnicianDialog,
  CancelWorkOrderDialog,
  LogTimeDialog,
  UploadWorkOrderPhotoDialog,
} from "@/components/organisms/work-order-dialogs";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import type { Person } from "@/features/people/people-model";
import {
  useSuggestedTechnicians,
  useWorkOrderAction,
  type WorkOrderAction,
} from "@/features/work-orders/api/use-work-orders";
import {
  workOrderPermissions,
  type TechnicianStatus,
  type WorkOrder,
} from "@/features/work-orders/work-order-model";
import { ApiError } from "@/lib/api-client";

type FormAction = "assignment" | "cancel" | "logs" | "parts" | "attachments";
type ActionButton =
  | {
      label: "acknowledge" | "confirm" | "reopen" | TechnicianStatus;
      action: WorkOrderAction;
    }
  | { label: FormAction; dialog: FormAction };

const errorKey = (error: Error | null) => {
  if (!error) return;
  if (error instanceof ApiError) {
    if (error.statusCode === 409) return "detail.errors.changed";
    if (error.statusCode === 403 || error.statusCode === 404)
      return "detail.errors.forbidden";
    if (error.code === "WORK_ORDER_TECHNICIAN_INELIGIBLE")
      return "detail.errors.ineligible";
    if (error.statusCode === 413) return "report.photos.errors.size";
    if (error.statusCode === 415) return "report.photos.errors.type";
  }
  return "detail.errors.save";
};

export const WorkOrderActions = ({
  order,
  user,
  people,
}: {
  order: WorkOrder;
  user: CurrentUser;
  people: Person[];
}) => {
  const { t } = useTranslation("work-orders");
  const toast = useToast();
  const [dialog, setDialog] = useState<FormAction>();
  const permissions = workOrderPermissions(order, user);
  const suggestions = useSuggestedTechnicians(
    order.id,
    permissions.checkAssignment,
  );
  const change = useWorkOrderAction(order.id);
  const buttons: ActionButton[] = [];

  if (permissions.checkAssignment && suggestions.isSuccess) {
    buttons.push({ label: "assignment", dialog: "assignment" });
  }
  if (permissions.acknowledge) {
    buttons.push({ label: "acknowledge", action: { type: "acknowledge" } });
  }
  if (permissions.technicianStatus) {
    buttons.push({
      label: permissions.technicianStatus,
      action: { type: "status", status: permissions.technicianStatus },
    });
  }
  if (permissions.review) {
    buttons.push(
      { label: "confirm", action: { type: "confirm" } },
      { label: "reopen", action: { type: "reopen" } },
    );
  }
  if (permissions.cancel) buttons.push({ label: "cancel", dialog: "cancel" });
  if (permissions.addEntries) {
    buttons.push(
      { label: "logs", dialog: "logs" },
      { label: "parts", dialog: "parts" },
      { label: "attachments", dialog: "attachments" },
    );
  }

  const allowedDialog = buttons.some(
    (button) => "dialog" in button && button.dialog === dialog,
  )
    ? dialog
    : undefined;
  const message = errorKey(change.error);
  const error = message && t(message);
  const loadingSuggestions =
    permissions.checkAssignment && suggestions.isPending;
  const suggestionsFailed =
    permissions.checkAssignment &&
    suggestions.isError &&
    !(
      suggestions.error instanceof ApiError &&
      suggestions.error.statusCode === 403
    );

  if (!buttons.length && !loadingSuggestions && !suggestionsFailed && !error)
    return null;

  const save = (action: WorkOrderAction) => {
    if (change.isPending) return;
    change.mutate(action, {
      onSuccess: () => {
        setDialog(undefined);
        toast({ message: t("detail.saved"), tone: "success" });
      },
    });
  };
  const dialogProps = {
    pending: change.isPending,
    error,
    onSave: save,
    onClose: () => {
      change.reset();
      setDialog(undefined);
    },
  };

  const variables = change.variables;
  const pendingAction =
    variables?.type === "status" ? variables.status : variables?.type;

  return (
    <section
      aria-label={t("detail.actions")}
      className="space-y-3 border-t border-slate-200 pt-4"
    >
      {loadingSuggestions && (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-slate-700"
        >
          <Spinner />
          {t("detail.assignment.loading")}
        </p>
      )}
      {suggestionsFailed && (
        <LoadError
          message={t("detail.assignment.loadError")}
          onRetry={() => void suggestions.refetch()}
        />
      )}
      {buttons.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {buttons.map((button) => (
            <Button
              key={button.label}
              size="sm"
              variant={button.label === "cancel" ? "danger" : "secondary"}
              disabled={change.isPending}
              loading={
                change.isPending &&
                !allowedDialog &&
                pendingAction === button.label
              }
              onClick={() => {
                if ("action" in button) {
                  save(button.action);
                } else {
                  change.reset();
                  setDialog(button.dialog);
                }
              }}
            >
              {t(`detail.action.${button.label}`)}
            </Button>
          ))}
        </div>
      )}
      {error && !allowedDialog && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {allowedDialog === "assignment" && (
        <AssignTechnicianDialog
          {...dialogProps}
          suggestions={suggestions.data ?? []}
          people={people.filter(
            (person) =>
              person.active &&
              (user.role === "dispatcher"
                ? person.role === "our_technician" && person.orgId === null
                : person.role === "client_technician" &&
                  person.orgId === order.clientId),
          )}
          assigneeId={order.assigneeId}
        />
      )}
      {allowedDialog === "cancel" && <CancelWorkOrderDialog {...dialogProps} />}
      {allowedDialog === "logs" && <LogTimeDialog {...dialogProps} />}
      {allowedDialog === "parts" && <AddPartDialog {...dialogProps} />}
      {allowedDialog === "attachments" && (
        <UploadWorkOrderPhotoDialog {...dialogProps} />
      )}
    </section>
  );
};
