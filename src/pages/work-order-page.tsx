import { Link, useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Spinner } from "@/components/atoms/spinner";
import { LoadError } from "@/components/molecules/load-error";
import { PriorityBadge } from "@/components/molecules/priority-badge";
import { StatusBadge } from "@/components/molecules/status-badge";
import { useWorkOrder } from "@/features/work-orders/api/use-work-orders";
import { workOrderId } from "@/features/work-orders/work-order-model";
import { NotFoundPage } from "@/pages/not-found-page";

const WorkOrderDetail = ({ id }: { id: string }) => {
  const { t } = useTranslation("work-orders");
  const { t: common } = useTranslation("common");
  const order = useWorkOrder(id);

  if (order.isPending) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm">
        <Spinner />
        {common("table.loading")}
      </p>
    );
  }
  if (order.isError) {
    return (
      <LoadError
        message={t("detail.loadError")}
        onRetry={() => void order.refetch()}
      />
    );
  }

  const { number, title, description, priority, status, locationPath } =
    order.data;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link
        to="/report"
        className="rounded-sm text-sm font-medium text-blue-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-blue-700"
      >
        {t("report.title")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{number}</h1>
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-lg font-semibold wrap-anywhere">{title}</h2>
        <div className="flex flex-wrap gap-2">
          <StatusBadge>{t(`detail.status.${status}`)}</StatusBadge>
          <PriorityBadge priority={priority} />
        </div>
        {locationPath.length > 0 && (
          <p className="text-sm wrap-anywhere text-slate-600">
            {locationPath.map(({ name }) => name).join(" / ")}
          </p>
        )}
        <p className="text-sm wrap-anywhere whitespace-pre-wrap text-slate-800">
          {description}
        </p>
      </section>
    </div>
  );
};

export const WorkOrderPage = () => {
  const { id } = useParams({ from: "/dashboard-layout/work-orders/$id" });
  return workOrderId.safeParse(id).success ? (
    <WorkOrderDetail id={id} />
  ) : (
    <NotFoundPage />
  );
};
