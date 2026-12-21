import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { ClientIdField } from "@/components/molecules/client-id-field";
import { LoadError } from "@/components/molecules/load-error";
import { SelectField } from "@/components/molecules/select-field";
import { StatusBadge } from "@/components/molecules/status-badge";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/organisms/data-table";
import { PreventiveVisitDialog } from "@/components/organisms/preventive-visit-dialog";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { useAuth } from "@/features/auth/auth-context";
import { canSchedulePreventive } from "@/features/auth/roles";
import { useClientDirectory } from "@/features/clients/api/use-clients";
import type { Client } from "@/features/clients/client-model";
import {
  useChangePreventiveVisit,
  usePreventiveVisits,
} from "@/features/scheduling/api/use-preventive-visits";
import {
  preventiveFiltersForm,
  preventiveProblem,
  type PreventiveSearch,
  type PreventiveVisit,
} from "@/features/scheduling/preventive-model";
import { ApiError } from "@/lib/api-client";
import { listPageSize } from "@/lib/page-schema";
import { useFormValidation } from "@/lib/use-form-validation";

const VisitFilters = ({
  search,
  clients,
  onApply,
}: {
  search: PreventiveSearch;
  clients?: Client[];
  onApply: (filters: PreventiveSearch) => void;
}) => {
  const { t } = useTranslation("preventive");
  const { t: orders } = useTranslation("work-orders");
  const form = useFormValidation(preventiveFiltersForm(t), {
    clientId: clients ? (search.clientId ?? "") : "",
    state: search.state ?? "",
  });
  return (
    <form
      aria-label={t("filters")}
      noValidate
      className="flex flex-wrap items-end gap-3 rounded-lg border border-brand-border bg-brand-surface p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const result = form.validate();
        if (result.success) onApply(result.data);
      }}
    >
      {clients && (
        <ClientIdField
          label={t("clientId")}
          clients={clients}
          {...form.field("clientId")}
        />
      )}
      <SelectField label={t("status")} {...form.field("state")}>
        <option value="">{t("allStates")}</option>
        <option value="active">{t("active")}</option>
        <option value="paused">{t("paused")}</option>
      </SelectField>
      <Button type="submit" size="sm">
        {orders("list.apply")}
      </Button>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          form.reset({ clientId: "", state: "" });
          onApply({});
        }}
      >
        {orders("list.clear")}
      </Button>
    </form>
  );
};

const PreventiveVisits = ({ user }: { user: CurrentUser }) => {
  const { t, i18n } = useTranslation("preventive");
  const search = useSearch({ from: "/dashboard-layout/schedules" });
  const navigate = useNavigate({ from: "/schedules" });
  const { clientId, state, page = 1 } = search;
  const visits = usePreventiveVisits(user, user.orgId ?? clientId);
  const directory = useClientDirectory(user.role === "platform_admin");
  const clients = (directory.data ?? []).filter(
    ({ maintenanceMode }) => maintenanceMode === "managed",
  );
  const names = new Map(clients.map(({ id, name }) => [id, name]));
  const change = useChangePreventiveVisit();
  const [editor, setEditor] = useState<{ visit?: PreventiveVisit }>();
  const rows = visits.data?.filter(
    ({ paused }) => !state || paused === (state === "paused"),
  );
  const lastPage = rows
    ? Math.max(1, Math.ceil(rows.length / listPageSize))
    : undefined;
  useEffect(() => {
    if (lastPage !== undefined && page > lastPage) {
      void navigate({
        search: (previous) => ({ ...previous, page: lastPage }),
        replace: true,
      });
    }
  }, [lastPage, page, navigate]);
  const dateTime = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const error = change.error instanceof ApiError ? change.error : undefined;
  const columns: DataTableColumn<PreventiveVisit>[] = [
    {
      id: "visit",
      header: t("visit"),
      cell: ({ report }) => (
        <div className="wrap-anywhere">
          <p className="font-medium">{report.title}</p>
          <p className="text-xs">{t(report.itemId ? "item" : "place")}</p>
        </div>
      ),
    },
    {
      id: "nextRunAt",
      header: t("nextRun"),
      cell: ({ nextRunAt }) => (
        <time dateTime={nextRunAt}>{dateTime.format(new Date(nextRunAt))}</time>
      ),
    },
    {
      id: "interval",
      header: t("interval"),
      cell: ({ intervalDays }) => t("days", { count: intervalDays }),
    },
    {
      id: "status",
      header: t("status"),
      cell: ({ paused, blockedReason, retryAt }) => (
        <div className="space-y-1">
          <StatusBadge
            tone={paused ? "neutral" : blockedReason ? "warning" : "info"}
          >
            {t(paused ? "paused" : blockedReason ? "blocked" : "active")}
          </StatusBadge>
          {!paused && blockedReason && (
            <p className="text-xs">
              {t(preventiveProblem(blockedReason) ?? "errors.retry")}
            </p>
          )}
          {!paused && retryAt && (
            <p className="text-xs">
              {t("retryAt", { date: dateTime.format(new Date(retryAt)) })}
            </p>
          )}
        </div>
      ),
    },
  ];
  if (!user.orgId)
    columns.push({
      id: "client",
      header: t("client"),
      cell: ({ clientId }) => (
        <span className="wrap-anywhere">{names.get(clientId) ?? clientId}</span>
      ),
    });
  columns.push({
    id: "actions",
    header: t("actions"),
    cell: (visit) => (
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={change.isPending}
          onClick={() => setEditor({ visit })}
        >
          {t("edit")}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={change.isPending}
          loading={
            change.isPending &&
            change.variables?.type === "update" &&
            change.variables.id === visit.id
          }
          onClick={() =>
            change.mutate({
              type: "update",
              id: visit.id,
              body: { paused: !visit.paused },
            })
          }
        >
          {t(visit.paused ? "resume" : "pause")}
        </Button>
      </div>
    ),
  });
  const offset = (page - 1) * listPageSize;

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <Button disabled={change.isPending} onClick={() => setEditor({})}>
          {t("create")}
        </Button>
      </header>
      <VisitFilters
        key={JSON.stringify([clientId, state])}
        search={search}
        clients={user.orgId ? undefined : clients}
        onApply={(search) => void navigate({ search })}
      />
      {change.error && (
        <p role="alert" className="text-sm text-red-700">
          {t(
            preventiveProblem(error?.code) ??
              (error?.statusCode === 403 ? "errors.forbidden" : "errors.save"),
          )}
        </p>
      )}
      {visits.isError ? (
        <LoadError
          message={t(
            visits.error instanceof ApiError && visits.error.statusCode === 403
              ? "errors.forbidden"
              : "errors.load",
          )}
          onRetry={() => void visits.refetch()}
        />
      ) : (
        <DataTable
          caption={t("title")}
          columns={columns}
          rows={rows?.slice(offset, offset + listPageSize) ?? []}
          getRowKey={({ id }) => id}
          loading={
            visits.isPending || (lastPage !== undefined && page > lastPage)
          }
          emptyMessage={t("empty")}
          pagination={{
            page,
            totalPages: lastPage ?? 1,
            onPageChange: (page) =>
              void navigate({ search: { ...search, page } }),
          }}
        />
      )}
      {editor && (
        <PreventiveVisitDialog
          user={user}
          clients={clients}
          listedClient={clientId}
          visit={editor.visit}
          onClose={() => setEditor(undefined)}
        />
      )}
    </section>
  );
};

export const PreventiveVisitsPage = () => {
  const { user } = useAuth();
  return (
    user && canSchedulePreventive(user) && <PreventiveVisits user={user} />
  );
};
