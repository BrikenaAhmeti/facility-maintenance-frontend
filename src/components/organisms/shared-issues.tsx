import { useTranslation } from "react-i18next";
import { LoadError } from "@/components/molecules/load-error";
import { StatusBadge } from "@/components/molecules/status-badge";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/organisms/data-table";
import { useCatalogCategories } from "@/features/catalog/api/use-catalog";
import { catalogName } from "@/features/catalog/catalog-model";
import { useSharedWorkOrders } from "@/features/work-orders/api/use-work-orders";
import {
  workOrderStatusTones,
  type SharedWorkOrder,
} from "@/features/work-orders/work-order-model";

export const SharedIssues = ({ clientId }: { clientId: string }) => {
  const { t, i18n } = useTranslation("work-orders");
  const { t: layout } = useTranslation("layout");
  const issues = useSharedWorkOrders(clientId);
  const categories = useCatalogCategories(Boolean(issues.data?.length));
  const labels = new Map(
    categories.data?.map((category) => [
      category.code,
      catalogName(category, i18n.resolvedLanguage),
    ]),
  );
  const columns: DataTableColumn<SharedWorkOrder>[] = [
    { id: "number", header: t("list.number"), cell: (issue) => issue.number },
    { id: "place", header: t("list.location"), cell: (issue) => issue.place },
    {
      id: "category",
      header: t("list.category"),
      cell: (issue) => labels.get(issue.category) ?? issue.category,
    },
    {
      id: "status",
      header: t("list.status"),
      cell: (issue) => (
        <StatusBadge tone={workOrderStatusTones[issue.status]}>
          {t(`detail.status.${issue.status}`)}
        </StatusBadge>
      ),
    },
  ];
  return issues.isError ? (
    <LoadError
      message={layout("shared.loadError")}
      onRetry={() => void issues.refetch()}
    />
  ) : (
    <DataTable
      rows={issues.data ?? []}
      columns={columns}
      getRowKey={(issue) => issue.number}
      loading={issues.isPending}
      emptyMessage={layout("shared.empty")}
      caption={layout("shared.title")}
    />
  );
};
