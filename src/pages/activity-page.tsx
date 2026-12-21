import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useId } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { ClientIdField } from "@/components/molecules/client-id-field";
import { FormField } from "@/components/molecules/form-field";
import { LoadError } from "@/components/molecules/load-error";
import { SelectField } from "@/components/molecules/select-field";
import { StatusBadge } from "@/components/molecules/status-badge";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/organisms/data-table";
import {
  activityFilterForm,
  activityOutcomes,
  activityTimeZone,
  type ActivityRecord,
  type ActivitySearch,
} from "@/features/activity/activity-model";
import { useActivity } from "@/features/activity/api/use-activity";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { useAuth } from "@/features/auth/auth-context";
import { useClientDirectory } from "@/features/clients/api/use-clients";
import type { Client } from "@/features/clients/client-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

const actions = [
  ["work_order.pdf_download", "pdf"],
  ["work_order.csv_download", "csv"],
  ["notification.email_delivery", "email"],
  ["notification.inbox_delivery", "inbox"],
  ["subscription.recovery_requested", "recovery"],
] as const;

const entities = [
  "work_order",
  "work_order_export",
  "notification_delivery",
  "subscription",
] as const;
const outcomeTones = {
  succeeded: "success",
  failed: "danger",
  denied: "warning",
  requested: "info",
} as const;
const blankFilters = {
  from: "",
  to: "",
  action: "",
  actor: "",
  entity: "",
  outcome: "",
  clientId: "",
};

const ActivityFilterForm = ({
  value,
  clients,
  onApply,
}: {
  value: ActivitySearch;
  clients?: Client[];
  onApply: (search: ActivitySearch) => void;
}) => {
  const { t } = useTranslation("activity");
  const { t: orders } = useTranslation("work-orders");
  const actionList = useId();
  const entityList = useId();
  const form = useFormValidation(activityFilterForm(t), {
    from: value.from ?? "",
    to: value.to ?? "",
    action: value.action ?? "",
    actor: value.actor ?? "",
    entity: value.entity ?? "",
    outcome: value.outcome ?? "",
    clientId: clients ? (value.clientId ?? "") : "",
  });

  return (
    <form
      aria-label={t("filters")}
      noValidate
      className="space-y-3 rounded-lg border border-brand-border bg-brand-surface p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const result = form.validate();
        if (result.success) onApply(result.data);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <FormField label={t("from")} type="date" {...form.field("from")} />
        <FormField label={t("to")} type="date" {...form.field("to")} />
        <FormField
          label={t("action")}
          list={actionList}
          maxLength={128}
          {...form.field("action")}
        />
        <datalist id={actionList}>
          {actions.map(([code, label]) => (
            <option key={code} value={code} label={t(`actions.${label}`)} />
          ))}
        </datalist>
        <FormField
          label={t("actor")}
          maxLength={128}
          {...form.field("actor")}
        />
        <FormField
          label={t("entityFilter")}
          list={entityList}
          maxLength={128}
          {...form.field("entity")}
        />
        <datalist id={entityList}>
          {entities.map((type) => (
            <option key={type} value={type} label={t(`entities.${type}`)} />
          ))}
        </datalist>
        <SelectField label={t("outcome")} {...form.field("outcome")}>
          <option value="">{t("anyOutcome")}</option>
          {activityOutcomes.map((outcome) => (
            <option key={outcome} value={outcome}>
              {t(`outcomes.${outcome}`)}
            </option>
          ))}
        </SelectField>
        {clients && (
          <ClientIdField
            label={t("clientId")}
            clients={clients}
            {...form.field("clientId")}
          />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm">
          {orders("list.apply")}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            form.reset(blankFilters);
            onApply({});
          }}
        >
          {orders("list.clear")}
        </Button>
      </div>
    </form>
  );
};

const Activity = ({
  user,
  search,
  onSearch,
}: {
  user: CurrentUser;
  search: ActivitySearch;
  onSearch: (search: ActivitySearch, replace?: boolean) => void;
}) => {
  const { t, i18n } = useTranslation("activity");
  const { clientId, page = 1, ...filters } = search;
  const platform = user.role === "platform_admin";
  const orgId = user.orgId?.toLowerCase();
  const blocked =
    !platform && (!orgId || Boolean(clientId && clientId !== orgId));
  const validDates = !filters.from || !filters.to || filters.from <= filters.to;
  const activity = useActivity(
    user,
    platform ? clientId : orgId,
    page,
    filters,
    !blocked && validDates,
  );
  const clients = useClientDirectory(platform);
  const names = new Map(clients.data?.map(({ id, name }) => [id, name]));
  const lastPage = activity.data && Math.max(1, activity.data.meta.totalPages);
  useEffect(() => {
    if (!blocked && lastPage !== undefined && page > lastPage)
      onSearch({ ...search, page: lastPage }, true);
  }, [blocked, lastPage, page, search, onSearch]);

  const dateTime = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: activityTimeZone,
  });
  const columns: DataTableColumn<ActivityRecord>[] = [
    {
      id: "time",
      header: t("time"),
      cell: ({ occurredAt }) => (
        <time dateTime={occurredAt}>
          {dateTime.format(new Date(occurredAt))}
        </time>
      ),
    },
    {
      id: "action",
      header: t("action"),
      cell: ({ action }) => {
        const label = actions.find(([code]) => code === action)?.[1];
        return label ? t(`actions.${label}`) : action;
      },
    },
    {
      id: "actor",
      header: t("actor"),
      cell: ({ actor }) =>
        actor === "system" ? (
          t("system")
        ) : (
          <span className="wrap-anywhere">{actor}</span>
        ),
    },
    {
      id: "entity",
      header: t("entity"),
      cell: ({ target }) => {
        const type = entities.find((entity) => entity === target.type);
        return (
          <div className="wrap-anywhere">
            <p>{type ? t(`entities.${type}`) : target.type}</p>
            <p className="text-xs">{target.id}</p>
          </div>
        );
      },
    },
    {
      id: "outcome",
      header: t("outcome"),
      cell: ({ outcome }) => (
        <StatusBadge tone={outcomeTones[outcome]}>
          {t(`outcomes.${outcome}`)}
        </StatusBadge>
      ),
    },
  ];
  if (platform)
    columns.push({
      id: "client",
      header: t("client"),
      cell: ({ clientId }) =>
        clientId ? (
          <span className="wrap-anywhere">
            {names.get(clientId) ?? clientId}
          </span>
        ) : (
          t("platform")
        ),
    });
  columns.push({
    id: "changedFields",
    header: t("changedFields"),
    cell: ({ changedFields }) => (
      <span className="wrap-anywhere">
        {changedFields.join(", ") || t("emptyField")}
      </span>
    ),
  });

  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      {blocked ? (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-red-700">
            {t("errors.ownClient")}
          </p>
          {orgId && (
            <Button variant="secondary" onClick={() => onSearch(filters)}>
              {t("ownActivity")}
            </Button>
          )}
        </div>
      ) : (
        <>
          <ActivityFilterForm
            key={JSON.stringify([clientId, filters])}
            value={search}
            clients={platform ? (clients.data ?? []) : undefined}
            onApply={onSearch}
          />
          {!validDates ? (
            <p role="alert" className="text-sm text-red-700">
              {t("errors.dateRange")}
            </p>
          ) : activity.isError ? (
            activity.error instanceof ApiError &&
            activity.error.statusCode === 403 ? (
              <p role="alert" className="text-sm text-red-700">
                {t("errors.forbidden")}
              </p>
            ) : (
              <LoadError
                message={t("errors.load")}
                onRetry={() => void activity.refetch()}
              />
            )
          ) : (
            <DataTable
              caption={t("title")}
              columns={columns}
              rows={activity.data?.data ?? []}
              getRowKey={({ eventId }) => eventId}
              loading={
                activity.isPending ||
                (lastPage !== undefined && page > lastPage)
              }
              emptyMessage={t("empty")}
              pagination={{
                page,
                totalPages: lastPage ?? 1,
                onPageChange: (page) => onSearch({ ...search, page }),
              }}
            />
          )}
        </>
      )}
    </section>
  );
};

export const PlatformActivityPage = () => {
  const { user } = useAuth();
  const search = useSearch({ from: "/dashboard-layout/admin/activity" });
  const navigate = useNavigate({ from: "/admin/activity" });
  return (
    user?.role === "platform_admin" && (
      <Activity
        user={user}
        search={search}
        onSearch={(search, replace) => void navigate({ search, replace })}
      />
    )
  );
};

export const ClientActivityPage = () => {
  const { user } = useAuth();
  const search = useSearch({ from: "/dashboard-layout/client/activity" });
  const navigate = useNavigate({ from: "/client/activity" });
  return (
    user?.role === "client_admin" && (
      <Activity
        user={user}
        search={search}
        onSearch={(search, replace) => void navigate({ search, replace })}
      />
    )
  );
};
