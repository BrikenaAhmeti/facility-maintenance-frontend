import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { useWorkOrderCsv } from "@/features/work-orders/api/use-work-order-downloads";
import type {
  WorkOrderAttention,
  WorkOrderFilters,
} from "@/features/work-orders/work-order-list";

export const WorkOrderCsvDownload = ({
  filters,
  attention,
  total,
  matchedAt,
}: {
  filters: WorkOrderFilters;
  attention?: WorkOrderAttention;
  total?: number;
  matchedAt?: number;
}) => {
  const { t } = useTranslation("work-orders");
  const download = useWorkOrderCsv();
  return (
    <div className="grid justify-items-start gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          disabled={total === undefined}
          loading={download.isPending}
          onClick={() => download.mutate({ filters, attention, matchedAt })}
        >
          {t("downloads.csv")}
        </Button>
        {total !== undefined && (
          <span className="text-sm">
            {t("downloads.count", { count: total })}
          </span>
        )}
      </div>
      {download.error && (
        <p role="alert" className="text-sm text-red-700">
          {t("downloads.csvError")}
        </p>
      )}
    </div>
  );
};
