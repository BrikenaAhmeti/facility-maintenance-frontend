import { useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import {
  catalogName,
  type CatalogCategory,
} from "@/features/catalog/catalog-model";
import type { Person } from "@/features/people/people-model";
import {
  workOrderSearchSchema,
  workOrderMode,
  workOrderView,
  type WorkOrderSearch,
} from "@/features/work-orders/work-order-list";
import {
  workOrderPriorities,
  workOrderStatuses,
} from "@/features/work-orders/work-order-model";

type Filters = Omit<WorkOrderSearch, "sortBy" | "sortOrder" | "page">;
type View = NonNullable<Filters["view"]>;

const filterSchema = workOrderSearchSchema.pick({
  search: true,
  status: true,
  priority: true,
  category: true,
  mode: true,
  assigneeId: true,
  nodeId: true,
  from: true,
  to: true,
});

export const WorkOrderFilters = ({
  filters,
  views,
  categories,
  people,
  showMode = false,
  onApply,
  onClear,
}: {
  filters: Filters & { view: View };
  views: readonly View[];
  categories: CatalogCategory[];
  people: Person[];
  showMode?: boolean;
  onApply: (filters: Filters) => void;
  onClear: () => void;
}) => {
  const { t, i18n } = useTranslation("work-orders");
  const { t: common } = useTranslation("common");
  const { t: reporting } = useTranslation("reporting");
  const categoryListId = useId();
  const assigneeListId = useId();
  const [view, setView] = useState(filters.view);
  const [error, setError] = useState<"assignee" | "dates">();

  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const next = filterSchema.parse(values);
    if (String(values.assigneeId ?? "").trim() && !next.assigneeId) {
      setError("assignee");
      return;
    }
    if (next.from && next.to && next.from > next.to) {
      setError("dates");
      return;
    }
    setError(undefined);
    onApply({
      ...filters,
      ...next,
      ...(next.from || next.to
        ? { day: undefined, month: undefined, year: undefined }
        : {}),
      view,
    });
  };

  return (
    <form
      onSubmit={apply}
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-4"
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(12rem,2fr)_repeat(3,minmax(0,1fr))]">
        <FormField
          type="search"
          name="search"
          label={t("list.search")}
          maxLength={254}
          defaultValue={filters.search}
        />
        <SelectField
          label={t("list.view")}
          value={view}
          onChange={(event) =>
            setView(workOrderView.parse(event.currentTarget.value))
          }
        >
          {views.map((option) => (
            <option key={option} value={option}>
              {t(`list.views.${option}`)}
            </option>
          ))}
        </SelectField>
        <SelectField
          name="status"
          label={t("list.status")}
          defaultValue={filters.status ?? ""}
        >
          <option value="">{t("list.allStatuses")}</option>
          {workOrderStatuses.map((status) => (
            <option key={status} value={status}>
              {t(`detail.status.${status}`)}
            </option>
          ))}
        </SelectField>
        <SelectField
          name="priority"
          label={t("list.priority")}
          defaultValue={filters.priority ?? ""}
        >
          <option value="">{t("list.allPriorities")}</option>
          {workOrderPriorities.map((priority) => (
            <option key={priority} value={priority}>
              {common(`priority.${priority}`)}
            </option>
          ))}
        </SelectField>
      </div>
      <details
        open={
          Boolean(
            filters.category ||
            filters.assigneeId ||
            filters.nodeId ||
            filters.from ||
            filters.to,
          ) || undefined
        }
      >
        <summary className="w-fit cursor-pointer rounded-sm text-sm font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-700">
          {t("list.moreFilters")}
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <FormField
            name="category"
            label={t("list.category")}
            maxLength={128}
            list={categoryListId}
            defaultValue={filters.category}
          />
          {showMode && (
            <SelectField
              name="mode"
              label={reporting("mode.label")}
              defaultValue={filters.mode ?? "managed"}
            >
              {workOrderMode.options.map((mode) => (
                <option key={mode} value={mode}>
                  {reporting(`mode.${mode}`)}
                </option>
              ))}
            </SelectField>
          )}
          <datalist id={categoryListId}>
            {categories.map((category) => (
              <option
                key={category.code}
                value={category.code}
                label={catalogName(category, i18n.resolvedLanguage)}
              />
            ))}
          </datalist>
          <FormField
            name="assigneeId"
            label={t("list.assigneeId")}
            list={assigneeListId}
            defaultValue={filters.assigneeId}
            disabled={view === "jobs"}
            error={error === "assignee" ? t("list.invalidAssignee") : undefined}
          />
          <datalist id={assigneeListId}>
            {people.map(({ userId, fullName }) => (
              <option key={userId} value={userId} label={fullName} />
            ))}
          </datalist>
          <FormField
            name="nodeId"
            label={t("list.nodeId")}
            maxLength={128}
            defaultValue={filters.nodeId}
          />
          <FormField
            type="date"
            name="from"
            label={t("list.from")}
            defaultValue={filters.from}
          />
          <FormField
            type="date"
            name="to"
            label={t("list.to")}
            defaultValue={filters.to}
            error={error === "dates" ? t("list.invalidDates") : undefined}
          />
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm">
          {t("list.apply")}
        </Button>
        <Button variant="secondary" size="sm" onClick={onClear}>
          {t("list.clear")}
        </Button>
      </div>
    </form>
  );
};
