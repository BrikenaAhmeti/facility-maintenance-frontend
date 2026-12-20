import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { Dialog } from "@/components/molecules/dialog";
import { LoadError } from "@/components/molecules/load-error";
import { PriorityBadge } from "@/components/molecules/priority-badge";
import { DataTable } from "@/components/organisms/data-table";
import { TechnicianWorkloads } from "@/components/organisms/technician-workloads";
import { AssignTechnicianDialog } from "@/components/organisms/work-order-dialogs";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { useTechnicianDirectory } from "@/features/people/api/use-people";
import type { Person } from "@/features/people/people-model";
import {
  useOpenWorkOrders,
  useSuggestedTechnicians,
  useWorkOrderAction,
} from "@/features/work-orders/api/use-work-orders";
import {
  formatOrderPath,
  orderDateFormatter,
  workOrderDirectoryRoles,
  workOrderPriorities,
  type WorkOrder,
} from "@/features/work-orders/work-order-model";
import { ApiError } from "@/lib/api-client";

const DispatchAssignment = ({
  orderId,
  available,
  people,
  onClose,
}: {
  orderId: string;
  available: boolean;
  people: Person[];
  onClose: () => void;
}) => {
  const { t } = useTranslation("work-orders");
  const suggestions = useSuggestedTechnicians(orderId, available);
  const change = useWorkOrderAction(orderId);
  const toast = useToast();
  const error =
    change.error instanceof ApiError &&
    change.error.code === "WORK_ORDER_TECHNICIAN_INELIGIBLE"
      ? "detail.errors.ineligible"
      : "detail.errors.save";

  if (!available && !change.isPending)
    return (
      <Dialog open title={t("detail.assignment.title")} onClose={onClose}>
        <p role="status">{t("detail.errors.changed")}</p>
      </Dialog>
    );

  if (!suggestions.isSuccess)
    return (
      <Dialog open title={t("detail.assignment.title")} onClose={onClose}>
        {suggestions.isError ? (
          <LoadError
            message={t("detail.assignment.loadError")}
            onRetry={() => void suggestions.refetch()}
          />
        ) : (
          <p role="status" className="flex items-center gap-2 text-sm">
            <Spinner />
            {t("detail.assignment.loading")}
          </p>
        )}
      </Dialog>
    );

  return (
    <AssignTechnicianDialog
      suggestions={suggestions.data}
      people={people}
      assigneeId={null}
      pending={change.isPending}
      error={change.isError ? t(error) : undefined}
      onClose={onClose}
      onSave={(action) =>
        change.mutate(action, {
          onSuccess: () => {
            toast({ message: t("detail.saved"), tone: "success" });
            onClose();
          },
          onError: (failure) => {
            if (failure instanceof ApiError && failure.statusCode === 409) {
              toast({ message: t("detail.errors.changed"), tone: "error" });
              onClose();
            }
          },
        })
      }
    />
  );
};

export const DispatchQueue = ({ user }: { user: CurrentUser }) => {
  const { t, i18n } = useTranslation("reporting");
  const { t: workOrders } = useTranslation("work-orders");
  const orders = useOpenWorkOrders(user, { mode: "managed" });
  const directory = useTechnicianDirectory(workOrderDirectoryRoles(user));
  const [selectedId, setSelectedId] = useState<string>();
  const people = directory.data ?? [];
  const names = new Map(
    people.map(({ userId, fullName }) => [userId, fullName]),
  );
  const workloads = new Map(
    people.filter(({ active }) => active).map(({ userId }) => [userId, 0]),
  );
  for (const { assigneeId, team } of orders.data ?? []) {
    if (assigneeId && team === "platform")
      workloads.set(assigneeId, (workloads.get(assigneeId) ?? 0) + 1);
  }
  const rows = (orders.data ?? [])
    .filter(
      ({ assigneeId, status }) =>
        !assigneeId && (status === "reported" || status === "reopened"),
    )
    .sort(
      (a, b) =>
        workOrderPriorities.indexOf(b.priority) -
          workOrderPriorities.indexOf(a.priority) ||
        Date.parse(a.dueAt) - Date.parse(b.dueAt) ||
        a.number.localeCompare(b.number),
    );
  const date = orderDateFormatter(i18n.resolvedLanguage);
  const close = () => setSelectedId(undefined);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section className="min-w-0 space-y-3">
        <h2 className="text-lg font-semibold">{t("dispatch.queue")}</h2>
        {orders.isError ? (
          <LoadError
            message={t("dispatch.loadError")}
            onRetry={() => void orders.refetch()}
          />
        ) : (
          <DataTable<WorkOrder>
            caption={t("dispatch.queue")}
            rows={rows}
            loading={orders.isPending}
            emptyMessage={t("dispatch.empty")}
            getRowKey={({ id }) => id}
            columns={[
              {
                id: "workOrder",
                header: workOrders("list.title"),
                cell: (order) => (
                  <div className="min-w-36 space-y-1">
                    <Link
                      to="/work-orders/$id"
                      params={{ id: order.id }}
                      className="rounded-sm font-semibold text-brand-accent-text underline underline-offset-4 focus-visible:outline-2"
                    >
                      {order.number}
                    </Link>
                    <p className="font-medium wrap-anywhere">{order.title}</p>
                    <p className="text-slate-600">
                      {formatOrderPath(order) || workOrders("list.noLocation")}
                    </p>
                  </div>
                ),
              },
              {
                id: "priority",
                header: workOrders("list.priority"),
                cell: ({ priority }) => <PriorityBadge priority={priority} />,
              },
              {
                id: "dueAt",
                header: workOrders("list.dueAt"),
                cell: ({ dueAt }) => (
                  <time dateTime={dueAt}>{date.format(new Date(dueAt))}</time>
                ),
              },
              {
                id: "assign",
                header: workOrders("detail.actions"),
                cell: ({ id, number }) => (
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={t("dispatch.assignOrder", { number })}
                    onClick={() => setSelectedId(id)}
                  >
                    {workOrders("detail.action.assignment")}
                  </Button>
                ),
              },
            ]}
          />
        )}
      </section>
      {directory.isError ? (
        <LoadError
          message={t("workload.loadError")}
          onRetry={() => void directory.refetch()}
        />
      ) : (
        !orders.isError && (
          <TechnicianWorkloads
            rows={[...workloads]
              .map(([userId, workload]) => ({ userId, workload }))
              .sort(
                (a, b) =>
                  b.workload - a.workload ||
                  (names.get(a.userId) ?? a.userId).localeCompare(
                    names.get(b.userId) ?? b.userId,
                  ),
              )}
            loading={orders.isPending || directory.isPending}
            personName={(id) => names.get(id) ?? id}
          />
        )
      )}
      {selectedId && (
        <DispatchAssignment
          key={selectedId}
          orderId={selectedId}
          available={rows.some(({ id }) => id === selectedId)}
          people={people}
          onClose={close}
        />
      )}
    </div>
  );
};
