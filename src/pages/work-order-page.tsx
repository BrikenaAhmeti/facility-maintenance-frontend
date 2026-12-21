import { Link, useParams, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { LoadError } from "@/components/molecules/load-error";
import { PriorityBadge } from "@/components/molecules/priority-badge";
import { StatusBadge } from "@/components/molecules/status-badge";
import { WorkOrderActions } from "@/components/organisms/work-order-actions";
import { WorkOrderEstimate } from "@/components/organisms/work-order-estimate";
import {
  WorkOrderParts,
  WorkOrderPhotos,
  WorkOrderTimeline,
} from "@/components/organisms/work-order-activity";
import { WorkOrderThread } from "@/components/organisms/work-order-thread";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { useAuth } from "@/features/auth/auth-context";
import { canViewReports } from "@/features/auth/roles";
import { useTechnicianDirectory } from "@/features/people/api/use-people";
import { useWorkOrderPdf } from "@/features/work-orders/api/use-work-order-downloads";
import { useWorkOrder } from "@/features/work-orders/api/use-work-orders";
import { estimatePermissions } from "@/features/work-orders/estimate-model";
import {
  formatOrderPath,
  orderDateFormatter,
  workOrderDirectoryRoles,
  workOrderId,
  workOrderPermissions,
  workOrderStatusTones,
} from "@/features/work-orders/work-order-model";
import { ApiError } from "@/lib/api-client";
import { NotFoundPage } from "@/pages/not-found-page";

const WorkOrderDetail = ({ id, user }: { id: string; user: CurrentUser }) => {
  const { t, i18n } = useTranslation("work-orders");
  const { t: common } = useTranslation("common");
  const { t: reporting } = useTranslation("reporting");
  const search = useSearch({ from: "/dashboard-layout/work-orders/$id" });
  const order = useWorkOrder(id);
  const download = useWorkOrderPdf();
  const directory = useTechnicianDirectory(
    order.data ? workOrderDirectoryRoles(user) : [],
  );

  if (order.isPending) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm">
        <Spinner />
        {common("table.loading")}
      </p>
    );
  }
  if (
    order.error instanceof ApiError &&
    [403, 404].includes(order.error.statusCode)
  ) {
    return <NotFoundPage />;
  }
  if (!order.data) {
    return (
      <LoadError
        message={t("detail.loadError")}
        onRetry={() => void order.refetch()}
      />
    );
  }

  const {
    number,
    title,
    description,
    priority,
    status,
    dueAt,
    assigneeId,
    history,
    logs,
    parts,
    attachments,
  } = order.data;
  const names = new Map(
    directory.data?.map(({ userId, fullName }) => [userId, fullName]),
  );
  const personName = (id: string) =>
    id === user.userId ? t("detail.you") : (names.get(id) ?? id);
  const location = formatOrderPath(order.data);
  const date = orderDateFormatter(i18n.resolvedLanguage);
  const visit = status === "en_route" ? history.at(-1) : undefined;
  const visitTime = visit && Date.parse(visit.occurredAt);
  const returnToReports = search.fromReports && canViewReports(user);
  const refresh = () => void order.refetch();

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link
        to={returnToReports ? "/reports" : "/work-orders"}
        search={search}
        className="rounded-sm text-sm font-medium text-blue-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-blue-700"
      >
        {returnToReports ? reporting("reports.back") : t("detail.back")}
      </Link>
      <header className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">{number}</h1>
            <h2 className="text-lg font-semibold wrap-anywhere">{title}</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone={workOrderStatusTones[status]}>
              {t(`detail.status.${status}`)}
            </StatusBadge>
            <PriorityBadge priority={priority} />
            <Button
              variant="secondary"
              size="sm"
              loading={download.isPending}
              onClick={() => download.mutate({ id, number })}
            >
              {t("downloads.pdf")}
            </Button>
          </div>
        </div>
        {download.error && (
          <p role="alert" className="text-sm text-red-700">
            {t("downloads.pdfError")}
          </p>
        )}
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div className="min-w-0">
            <dt className="font-medium text-slate-700">{t("list.location")}</dt>
            <dd className="wrap-anywhere">
              {location || t("list.noLocation")}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="font-medium text-slate-700">{t("list.assignee")}</dt>
            <dd className="wrap-anywhere">
              {assigneeId ? personName(assigneeId) : t("list.unassigned")}
            </dd>
          </div>
          <div>
            <dt className="font-medium text-slate-700">{t("list.dueAt")}</dt>
            <dd>
              <time dateTime={dueAt}>{date.format(new Date(dueAt))}</time>
            </dd>
          </div>
        </dl>
        {visitTime !== undefined &&
          visit?.etaMinMinutes != null &&
          visit.etaMaxMinutes != null && (
            <p className="text-sm font-medium">
              {t("detail.arrival", {
                range: date.formatRange(
                  new Date(visitTime + visit.etaMinMinutes * 60_000),
                  new Date(visitTime + visit.etaMaxMinutes * 60_000),
                ),
              })}
            </p>
          )}
        <p className="text-sm wrap-anywhere whitespace-pre-wrap text-slate-800">
          {description}
        </p>
        <WorkOrderActions
          order={order.data}
          user={user}
          people={directory.data ?? []}
        />
      </header>
      {order.isRefetchError && (
        <LoadError message={t("detail.loadError")} onRetry={refresh} />
      )}
      {estimatePermissions(order.data, user).view && (
        <WorkOrderEstimate key={user.userId} order={order.data} user={user} />
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-5">
          {workOrderPermissions(order.data, user).reply && (
            <WorkOrderThread
              orderId={id}
              userId={user.userId}
              personName={(id) =>
                id === user.userId
                  ? t("detail.you")
                  : (names.get(id) ?? t("messages.participant"))
              }
            />
          )}
          <WorkOrderTimeline
            history={history}
            logs={logs}
            personName={personName}
          />
        </div>
        <div className="min-w-0 space-y-5">
          <WorkOrderPhotos
            attachments={attachments}
            refreshing={order.isRefetching}
            onRefresh={refresh}
          />
          <WorkOrderParts parts={parts} />
        </div>
      </div>
    </div>
  );
};

export const WorkOrderPage = () => {
  const { user } = useAuth();
  const { id } = useParams({ from: "/dashboard-layout/work-orders/$id" });
  if (!user) return null;
  return workOrderId.safeParse(id).success ? (
    <WorkOrderDetail key={id} id={id} user={user} />
  ) : (
    <NotFoundPage />
  );
};
