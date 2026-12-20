import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import {
  catalogName,
  type CatalogCategory,
} from "@/features/catalog/catalog-model";
import type { Client } from "@/features/clients/client-model";
import { useLayoutTree } from "@/features/layout/api/use-layout";
import type { Person } from "@/features/people/people-model";
import { catalogLabel, type City } from "@/features/plans/plan-model";
import {
  workOrderFiltersSchema,
  workOrderMode,
  type WorkOrderFilters,
} from "@/features/work-orders/work-order-list";
import { workOrderStatuses } from "@/features/work-orders/work-order-model";

type FilterError = "invalidDates" | "invalidDuration" | "tooManyTechnicians";

export const ReportFilters = ({
  user,
  filters,
  clients,
  cities,
  categories,
  people,
  onApply,
  onClear,
}: {
  user: CurrentUser;
  filters: WorkOrderFilters;
  clients: Client[];
  cities: City[];
  categories: CatalogCategory[];
  people: Person[];
  onApply: (filters: WorkOrderFilters) => void;
  onClear: () => void;
}) => {
  const { t, i18n } = useTranslation("reporting");
  const { t: workOrders } = useTranslation("work-orders");
  const platform = user.role === "platform_admin";
  const [clientId, setClientId] = useState(filters.clientId ?? "");
  const [siteRef, setSiteRef] = useState(filters.siteRef ?? "");
  const [error, setError] = useState<FilterError>();
  const tree = useLayoutTree((platform ? clientId : user.orgId) || null);
  const sites = new Map(
    (tree.data ?? []).flatMap(({ siteRef, name }) =>
      siteRef ? [[siteRef, name] as const] : [],
    ),
  );
  const technicians = new Map(
    people
      .filter(
        ({ role }) => role === "our_technician" || role === "client_technician",
      )
      .map(({ userId, fullName }) => [userId, fullName]),
  );
  for (const id of filters.assigneeIds ?? []) {
    if (!technicians.has(id)) technicians.set(id, id);
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const assigneeIds = form.getAll("assigneeIds");
    const values = Object.fromEntries(form);
    const next = workOrderFiltersSchema.parse({
      ...values,
      assigneeIds: assigneeIds.length ? assigneeIds : undefined,
    });
    const { from, to, minElapsedMinutes, maxElapsedMinutes } = next;
    if (from && to && from > to) return setError("invalidDates");
    if (
      (values.minElapsedMinutes && minElapsedMinutes === undefined) ||
      (values.maxElapsedMinutes && maxElapsedMinutes === undefined) ||
      (minElapsedMinutes !== undefined &&
        maxElapsedMinutes !== undefined &&
        minElapsedMinutes > maxElapsedMinutes)
    )
      return setError("invalidDuration");
    if (assigneeIds.length > 50) return setError("tooManyTechnicians");
    setError(undefined);
    onApply({
      ...next,
      ...(from || to
        ? {}
        : { day: filters.day, month: filters.month, year: filters.year }),
      siteRef: next.siteRef,
    });
  };

  return (
    <form
      noValidate
      aria-label={t("filters.title")}
      onSubmit={submit}
      className="space-y-4 rounded-xl border border-brand-border bg-brand-surface p-4"
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {platform && (
          <>
            <SelectField
              name="mode"
              label={t("mode.label")}
              defaultValue={filters.mode ?? "managed"}
            >
              {workOrderMode.options.map((mode) => (
                <option value={mode} key={mode}>
                  {t(`mode.${mode}`)}
                </option>
              ))}
            </SelectField>
            <SelectField
              name="clientId"
              label={t("filters.client")}
              value={clientId}
              onChange={(event) => {
                setClientId(event.currentTarget.value);
                setSiteRef("");
              }}
            >
              <option value="">{t("filters.allClients")}</option>
              {clientId && !clients.some(({ id }) => id === clientId) && (
                <option value={clientId}>{clientId}</option>
              )}
              {clients.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </SelectField>
          </>
        )}
        <SelectField
          name="city"
          label={t("filters.city")}
          defaultValue={filters.city ?? ""}
        >
          <option value="">{t("filters.allCities")}</option>
          {filters.city &&
            !cities.some(({ code }) => code === filters.city) && (
              <option value={filters.city}>{filters.city}</option>
            )}
          {cities.map((city) => (
            <option key={city.code} value={city.code}>
              {catalogLabel(city, i18n.resolvedLanguage)}
            </option>
          ))}
        </SelectField>
        <SelectField
          name="siteRef"
          label={t("filters.site")}
          value={siteRef}
          onChange={(event) => setSiteRef(event.currentTarget.value)}
          disabled={platform && !clientId && !siteRef}
        >
          <option value="">
            {platform && !clientId
              ? t("filters.chooseClient")
              : t("filters.allSites")}
          </option>
          {siteRef && !sites.has(siteRef) && (
            <option value={siteRef}>{siteRef}</option>
          )}
          {[...sites].map(([ref, name]) => (
            <option key={ref} value={ref}>
              {name}
            </option>
          ))}
        </SelectField>
        <SelectField
          name="reporterId"
          label={t("filters.reporter")}
          defaultValue={filters.reporterId ?? ""}
        >
          <option value="">{t("filters.allReporters")}</option>
          {filters.reporterId &&
            !people.some(({ userId }) => userId === filters.reporterId) && (
              <option value={filters.reporterId}>{filters.reporterId}</option>
            )}
          {people.map(({ userId, fullName }) => (
            <option key={userId} value={userId}>
              {fullName}
            </option>
          ))}
        </SelectField>
        <SelectField
          name="category"
          label={workOrders("list.category")}
          defaultValue={filters.category ?? ""}
        >
          <option value="">{t("filters.allCategories")}</option>
          {filters.category &&
            !categories.some(({ code }) => code === filters.category) && (
              <option value={filters.category}>{filters.category}</option>
            )}
          {categories.map((category) => (
            <option key={category.code} value={category.code}>
              {catalogName(category, i18n.resolvedLanguage)}
            </option>
          ))}
        </SelectField>
        <SelectField
          name="status"
          label={workOrders("list.status")}
          defaultValue={filters.status ?? ""}
        >
          <option value="">{workOrders("list.allStatuses")}</option>
          {workOrderStatuses.map((status) => (
            <option key={status} value={status}>
              {workOrders(`detail.status.${status}`)}
            </option>
          ))}
        </SelectField>
        <FormField
          type="date"
          name="from"
          label={workOrders("list.from")}
          defaultValue={filters.from}
        />
        <FormField
          type="date"
          name="to"
          label={workOrders("list.to")}
          defaultValue={filters.to}
          error={error === "invalidDates" ? t(`filters.${error}`) : undefined}
        />
        <FormField
          type="number"
          min={0}
          name="minElapsedMinutes"
          label={t("filters.minDuration")}
          defaultValue={filters.minElapsedMinutes}
        />
        <FormField
          type="number"
          min={0}
          name="maxElapsedMinutes"
          label={t("filters.maxDuration")}
          defaultValue={filters.maxElapsedMinutes}
          error={
            error === "invalidDuration" ? t(`filters.${error}`) : undefined
          }
        />
      </div>
      <fieldset className="rounded-lg border border-brand-border px-3 py-2">
        <legend className="px-1 text-sm font-medium">
          {t("filters.technicians")}
        </legend>
        {technicians.size ? (
          <div className="grid max-h-40 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {[...technicians].map(([id, name]) => (
              <label
                key={id}
                className="flex min-h-8 items-center gap-2 text-sm wrap-anywhere"
              >
                <input
                  type="checkbox"
                  name="assigneeIds"
                  value={id}
                  defaultChecked={filters.assigneeIds?.includes(id)}
                  className="size-4 shrink-0 accent-brand-deep focus-visible:outline-2 focus-visible:outline-offset-2"
                />
                {name}
              </label>
            ))}
          </div>
        ) : (
          <p className="text-sm text-brand-accent-text">
            {t("filters.noTechnicians")}
          </p>
        )}
        {error === "tooManyTechnicians" && (
          <p role="alert" className="text-sm text-red-700">
            {t(`filters.${error}`)}
          </p>
        )}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm">
          {workOrders("list.apply")}
        </Button>
        <Button size="sm" variant="secondary" onClick={onClear}>
          {workOrders("list.clear")}
        </Button>
      </div>
    </form>
  );
};
