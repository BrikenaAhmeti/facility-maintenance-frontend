import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { DataTable } from "@/components/organisms/data-table";
import {
  orderDateFormatter,
  type WorkOrderDetail,
} from "@/features/work-orders/work-order-model";

const panel =
  "min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";
const heading = "text-lg font-semibold tracking-tight";

export const WorkOrderTimeline = ({
  history,
  logs,
  personName,
}: Pick<WorkOrderDetail, "history" | "logs"> & {
  personName: (id: string) => string;
}) => {
  const { t, i18n } = useTranslation("work-orders");
  const date = orderDateFormatter(i18n.resolvedLanguage);
  const entries = [
    ...history.map((entry) => ({
      type: "history" as const,
      at: entry.occurredAt,
      entry,
    })),
    ...logs.map((entry) => ({
      type: "log" as const,
      at: entry.createdAt,
      entry,
    })),
  ].sort((left, right) => Date.parse(left.at) - Date.parse(right.at));

  return (
    <section className={panel}>
      <h2 className={heading}>{t("detail.history")}</h2>
      {entries.length ? (
        <ol className="ms-1 space-y-5 border-s border-slate-200 ps-4">
          {entries.map((item) => {
            const { entry, at } = item;
            const title =
              item.type === "history"
                ? t(`detail.historyActions.${item.entry.action}`, {
                    status: t(`detail.status.${item.entry.toStatus}`),
                  })
                : t("detail.log", { count: item.entry.minutes });
            const authorId =
              item.type === "history"
                ? item.entry.actorId
                : item.entry.authorId;
            const note =
              item.type === "history"
                ? (item.entry.workSummary ??
                  item.entry.note ??
                  item.entry.reason)
                : item.entry.note;
            return (
              <li
                key={`${item.type}:${entry.id}`}
                className="relative space-y-1 before:absolute before:start-[-1.25rem] before:top-1.5 before:size-2 before:rounded-full before:bg-slate-400"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    {title}
                  </p>
                  <time dateTime={at} className="text-xs text-slate-600">
                    {date.format(new Date(at))}
                  </time>
                </div>
                <p className="text-xs wrap-anywhere text-slate-600">
                  {t("detail.by", { name: personName(authorId) })}
                </p>
                {item.type === "history" &&
                  (item.entry.action === "assigned" ||
                    item.entry.action === "reopened") &&
                  item.entry.assigneeId && (
                    <p className="text-sm wrap-anywhere text-slate-700">
                      {t(
                        item.entry.action === "assigned"
                          ? "detail.assignedTo"
                          : "detail.previousAssignee",
                        { name: personName(item.entry.assigneeId) },
                      )}
                    </p>
                  )}
                {item.type === "history" &&
                  item.entry.etaMinMinutes != null &&
                  item.entry.etaMaxMinutes != null && (
                    <p className="text-sm text-slate-700">
                      {t("detail.eta", {
                        min: item.entry.etaMinMinutes,
                        max: item.entry.etaMaxMinutes,
                      })}
                    </p>
                  )}
                {note && (
                  <p className="text-sm wrap-anywhere whitespace-pre-wrap text-slate-800">
                    {note}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-sm text-slate-600">{t("detail.noHistory")}</p>
      )}
    </section>
  );
};

export const WorkOrderParts = ({ parts }: Pick<WorkOrderDetail, "parts">) => {
  const { t, i18n } = useTranslation("work-orders");
  const price = new Intl.NumberFormat(i18n.resolvedLanguage, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const quantityFormat = new Intl.NumberFormat(i18n.resolvedLanguage);
  return (
    <section className={panel}>
      <h2 className={heading}>{t("detail.parts")}</h2>
      {parts.length ? (
        <DataTable
          caption={t("detail.parts")}
          rows={parts}
          getRowKey={({ id }) => id}
          columns={[
            {
              id: "name",
              header: t("detail.part"),
              cell: ({ name }) => <span className="wrap-anywhere">{name}</span>,
            },
            {
              id: "quantity",
              header: t("detail.quantity"),
              cell: ({ quantity }) => quantityFormat.format(quantity),
            },
            {
              id: "unitPrice",
              header: t("detail.unitPrice"),
              cell: ({ unitPrice }) => price.format(unitPrice),
            },
          ]}
        />
      ) : (
        <p className="text-sm text-slate-600">{t("detail.noParts")}</p>
      )}
    </section>
  );
};

export const WorkOrderPhotos = ({
  attachments,
  refreshing,
  onRefresh,
}: Pick<WorkOrderDetail, "attachments"> & {
  refreshing: boolean;
  onRefresh: () => void;
}) => {
  const { t } = useTranslation("work-orders");
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={heading}>{t("detail.photos")}</h2>
        {attachments.length > 0 && (
          <Button
            size="sm"
            variant="secondary"
            loading={refreshing}
            onClick={onRefresh}
          >
            {t("detail.refreshPhotos")}
          </Button>
        )}
      </div>
      {attachments.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {attachments.map(({ id, kind, downloadUrl }, index) => {
            const label = t(`detail.photoKinds.${kind}`);
            const name = t("detail.photoLabel", {
              kind: label,
              number: index + 1,
            });
            return (
              <li key={id} className="min-w-0">
                <a
                  href={downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t("detail.openPhoto", { name })}
                  className="block overflow-hidden rounded-lg border border-slate-200 bg-slate-50 hover:border-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  <img
                    src={downloadUrl}
                    alt={name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="aspect-[4/3] w-full bg-slate-100 object-cover"
                  />
                  <span className="block px-2 py-1 text-sm font-medium text-slate-800">
                    {label}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-slate-600">{t("detail.noPhotos")}</p>
      )}
    </section>
  );
};
