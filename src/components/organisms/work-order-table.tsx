import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { PriorityBadge } from "@/components/molecules/priority-badge";
import { StatusBadge } from "@/components/molecules/status-badge";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/organisms/data-table";
import {
  workOrderSortBy,
  type WorkOrderSearch,
  type WorkOrderSortField,
} from "@/features/work-orders/work-order-list";
import {
  formatOrderPath,
  openWorkOrderStatuses,
  orderDateFormatter,
  workOrderStatusTones,
  type WorkOrder,
} from "@/features/work-orders/work-order-model";

type WorkOrderTableProps = {
  rows: WorkOrder[];
  search: WorkOrderSearch;
  sortBy: WorkOrderSortField;
  sortOrder: NonNullable<WorkOrderSearch["sortOrder"]>;
  assigneeName: (id: string) => string;
  loading: boolean;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onSortChange: (
    field: WorkOrderSortField,
    order: NonNullable<WorkOrderSearch["sortOrder"]>,
  ) => void;
};

export const WorkOrderTable = ({
  rows,
  search,
  sortBy,
  sortOrder,
  assigneeName,
  loading,
  page,
  totalPages,
  onPageChange,
  onSortChange,
}: WorkOrderTableProps) => {
  const { t, i18n } = useTranslation("work-orders");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const date = orderDateFormatter(i18n.resolvedLanguage);
  const columns: DataTableColumn<WorkOrder>[] = [
    {
      id: "number",
      header: t("list.number"),
      cell: ({ id, number }) => (
        <Link
          to="/work-orders/$id"
          params={{ id }}
          search={search}
          className="rounded-sm font-semibold whitespace-nowrap text-blue-800 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-blue-700"
        >
          {number}
        </Link>
      ),
    },
    {
      id: "title",
      header: t("list.titleColumn"),
      cell: ({ title }) => (
        <span className="block min-w-36 wrap-anywhere">{title}</span>
      ),
    },
    {
      id: "location",
      header: t("list.location"),
      cell: (order) => (
        <span className="block min-w-28 wrap-anywhere text-slate-700">
          {formatOrderPath(order) || t("list.noLocation")}
        </span>
      ),
    },
    {
      id: "priority",
      header: t("list.priority"),
      cell: ({ priority }) => <PriorityBadge priority={priority} />,
    },
    {
      id: "status",
      header: t("list.status"),
      cell: ({ status }) => (
        <StatusBadge tone={workOrderStatusTones[status]}>
          {t(`detail.status.${status}`)}
        </StatusBadge>
      ),
    },
    {
      id: "assignee",
      header: t("list.assignee"),
      cell: ({ assigneeId }) => (
        <span className="block min-w-24 wrap-anywhere">
          {assigneeId ? assigneeName(assigneeId) : t("list.unassigned")}
        </span>
      ),
    },
    {
      id: "dueAt",
      header: t("list.dueAt"),
      cell: ({ dueAt, status }) => {
        const due = new Date(dueAt);
        const overdue =
          openWorkOrderStatuses.has(status) && due.getTime() < now;
        return (
          <div
            className={
              overdue
                ? "whitespace-nowrap font-medium text-red-700"
                : "whitespace-nowrap"
            }
          >
            <time dateTime={dueAt}>{date.format(due)}</time>
            {overdue && <p className="text-xs">{t("list.overdue")}</p>}
          </div>
        );
      },
    },
  ];

  return (
    <DataTable
      caption={t("list.title")}
      columns={columns}
      rows={rows}
      getRowKey={({ id }) => id}
      emptyMessage={t("list.empty")}
      loading={loading}
      pagination={{ page, totalPages, onPageChange }}
      sorting={{
        columns: ["number", "title", "priority", "status", "dueAt"],
        sort: {
          column: sortBy,
          direction: sortOrder === "asc" ? "ascending" : "descending",
        },
        onSortChange: ({ column, direction }) => {
          const field = workOrderSortBy.parse(column);
          onSortChange(field, direction === "ascending" ? "asc" : "desc");
        },
      }}
    />
  );
};
