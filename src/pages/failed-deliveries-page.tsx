import { useNavigate, useSearch } from "@tanstack/react-router";
import type { ParseKeys } from "i18next";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { LoadError } from "@/components/molecules/load-error";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/organisms/data-table";
import { useAuth } from "@/features/auth/auth-context";
import {
  useFailedDeliveries,
  useRetryDelivery,
} from "@/features/notifications/api/use-failed-deliveries";
import type { FailedDelivery } from "@/features/notifications/failed-delivery-model";
import { ApiError, endSession } from "@/lib/api-client";

const retryErrorKeys: Partial<Record<number, ParseKeys<"notifications">>> = {
  403: "errors.forbidden",
  404: "errors.entryMissing",
  409: "errors.conflict",
};

const FailedDeliveries = ({ userId }: { userId: string }) => {
  const { t, i18n } = useTranslation("notifications");
  const { t: auth } = useTranslation("auth");
  const { signOut } = useAuth();
  const toast = useToast();
  const { page = 1 } = useSearch({
    from: "/dashboard-layout/admin/failed-deliveries",
  });
  const navigate = useNavigate({ from: "/admin/failed-deliveries" });
  const deliveries = useFailedDeliveries(userId, page);
  const retry = useRetryDelivery(userId);
  const lastPage =
    deliveries.data && Math.max(1, deliveries.data.meta.totalPages);
  const errorStatus =
    deliveries.error instanceof ApiError
      ? deliveries.error.statusCode
      : undefined;
  const retryStatus =
    retry.error instanceof ApiError ? retry.error.statusCode : undefined;
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  useEffect(() => {
    if (lastPage !== undefined && !deliveries.isError && page > lastPage) {
      void navigate({
        search: { page: lastPage === 1 ? undefined : lastPage },
        replace: true,
      });
    }
  }, [deliveries.isError, lastPage, navigate, page]);

  const columns: DataTableColumn<FailedDelivery>[] = [
    {
      id: "event",
      header: t("table.event"),
      cell: ({ eventId, type, version, producer }) => (
        <div className="min-w-32 space-y-1">
          <div>{type ?? t("unknownEvent")}</div>
          {version !== null && producer && (
            <div className="text-xs text-slate-600">
              {t("eventSource", { producer, version })}
            </div>
          )}
          {eventId && (
            <div className="max-w-64 break-all font-mono text-xs text-slate-600">
              {eventId}
            </div>
          )}
        </div>
      ),
    },
    {
      id: "failure",
      header: t("table.failure"),
      cell: ({ reason }) => t(`reason.${reason}`),
    },
    {
      id: "failedAt",
      header: t("table.failedAt"),
      cell: ({ failedAt }) => date.format(new Date(failedAt)),
    },
    {
      id: "status",
      header: t("table.status"),
      cell: ({ status }) => t(`status.${status}`),
    },
    {
      id: "retryCount",
      header: t("table.retries"),
      cell: ({ retryCount }) => retryCount,
    },
    {
      id: "action",
      header: t("table.action"),
      cell: (entry) =>
        entry.status === "failed" && entry.retryable ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={retry.isPending}
            loading={retry.isPending && retry.variables === entry.id}
            aria-label={t("retryEntry", { id: entry.eventId ?? entry.id })}
            onClick={() =>
              retry.mutate(entry.id, {
                onSuccess: () =>
                  toast({ message: t("retryQueued"), tone: "success" }),
              })
            }
          >
            {t("retry")}
          </Button>
        ) : null,
    },
  ];

  return (
    <section
      className="mx-auto max-w-6xl space-y-5"
      aria-labelledby="failed-deliveries-title"
    >
      <h1
        id="failed-deliveries-title"
        className="text-3xl font-semibold sm:text-4xl"
      >
        {t("title")}
      </h1>
      {errorStatus === 401 || retryStatus === 401 ? (
        <div className="grid justify-items-start gap-3">
          <p role="alert" className="text-sm text-red-700">
            {auth("errors.sessionExpired")}
          </p>
          <Button
            variant="secondary"
            onClick={() => void signOut().catch(endSession)}
          >
            {auth("goToSignIn")}
          </Button>
        </div>
      ) : errorStatus === 403 ? (
        <p role="alert" className="text-sm text-red-700">
          {t("errors.forbidden")}
        </p>
      ) : deliveries.isError ? (
        <LoadError
          message={t(
            errorStatus === 404 ? "errors.listMissing" : "errors.load",
          )}
          onRetry={() => void deliveries.refetch()}
        />
      ) : (
        <>
          {retry.isError && (
            <p role="alert" className="text-sm text-red-700">
              {t(
                (retryStatus && retryErrorKeys[retryStatus]) || "errors.retry",
              )}
            </p>
          )}
          <DataTable
            columns={columns}
            rows={deliveries.data?.data ?? []}
            getRowKey={({ id }) => id}
            caption={t("title")}
            loading={
              deliveries.isPending ||
              (lastPage !== undefined && page > lastPage)
            }
            emptyMessage={t("empty")}
            pagination={{
              page,
              totalPages: lastPage ?? 1,
              onPageChange: (page) =>
                void navigate({
                  search: { page: page === 1 ? undefined : page },
                }),
            }}
          />
        </>
      )}
    </section>
  );
};

export const FailedDeliveriesPage = () => {
  const { user } = useAuth();
  return user?.role === "platform_admin" ? (
    <FailedDeliveries userId={user.userId} />
  ) : null;
};
