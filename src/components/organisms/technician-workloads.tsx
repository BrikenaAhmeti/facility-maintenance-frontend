import { useTranslation } from "react-i18next";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/organisms/data-table";

type Workload = {
  userId: string;
  workload: number;
  averageFirstAcknowledgementMinutes?: number | null;
  averageCompletionMinutes?: number | null;
};

export const TechnicianWorkloads = ({
  rows,
  personName,
  loading,
  showTiming = false,
}: {
  rows: Workload[];
  personName: (userId: string) => string;
  loading: boolean;
  showTiming?: boolean;
}) => {
  const { t, i18n } = useTranslation("reporting");
  const number = new Intl.NumberFormat(i18n.resolvedLanguage, {
    maximumFractionDigits: 2,
  });
  const duration = (minutes: number | null | undefined) =>
    minutes == null ? t("notAvailable") : number.format(minutes);
  const columns: DataTableColumn<Workload>[] = [
    {
      id: "name",
      header: t("workload.technician"),
      cell: ({ userId }) => personName(userId),
      sortValue: ({ userId }) => personName(userId),
    },
    {
      id: "workload",
      header: t("workload.open"),
      cell: ({ workload }) => number.format(workload),
      sortValue: ({ workload }) => workload,
    },
  ];
  if (showTiming)
    columns.push(
      {
        id: "acknowledgement",
        header: t("workload.acknowledgement"),
        cell: ({ averageFirstAcknowledgementMinutes }) =>
          duration(averageFirstAcknowledgementMinutes),
        sortValue: ({ averageFirstAcknowledgementMinutes }) =>
          averageFirstAcknowledgementMinutes,
      },
      {
        id: "completion",
        header: t("workload.completion"),
        cell: ({ averageCompletionMinutes }) =>
          duration(averageCompletionMinutes),
        sortValue: ({ averageCompletionMinutes }) => averageCompletionMinutes,
      },
    );

  return (
    <section className="min-w-0 space-y-3">
      <h2 className="text-lg font-semibold">{t("workload.title")}</h2>
      <DataTable
        caption={t("workload.title")}
        loading={loading}
        columns={columns}
        rows={rows}
        getRowKey={({ userId }) => userId}
        emptyMessage={t("workload.empty")}
      />
    </section>
  );
};
