import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { RegistrationStatusBadge } from "@/components/molecules/registration-status-badge";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/organisms/data-table";
import { RegistrationReviewDrawer } from "@/components/organisms/registration-review-drawer";
import { useRegistrationPage } from "@/features/registration/api/use-registration-review";
import {
  formatRegistrationDate,
  registrationStatus,
  registrationStatuses,
  type Registration,
} from "@/features/registration/registration-model";

const pageSize = 10;

export const RegistrationReviewPage = () => {
  const { t, i18n } = useTranslation("registration");
  const { status, page } = useSearch({
    from: "/dashboard-layout/admin/registrations",
  });
  const navigate = useNavigate({ from: "/admin/registrations" });
  const list = useRegistrationPage({ status, page, pageSize });
  const filterId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const lastPage = list.data && Math.max(1, list.data.meta.totalPages);

  useEffect(() => {
    if (lastPage !== undefined && page > lastPage) {
      void navigate({ search: { status, page: lastPage }, replace: true });
    }
  }, [lastPage, page, status, navigate]);

  const columns: DataTableColumn<Registration>[] = [
    {
      id: "contact",
      header: t("review.contact"),
      cell: ({ fullName, email }) => (
        <>
          <p className="font-medium">{fullName}</p>
          <p className="text-slate-600">{email}</p>
        </>
      ),
    },
    {
      id: "client",
      header: t("clientType"),
      cell: ({ organizationType }) =>
        t(`clientTypes.${organizationType}.label`),
    },
    {
      id: "status",
      header: t("review.status"),
      cell: ({ status }) => <RegistrationStatusBadge status={status} />,
    },
    {
      id: "received",
      header: t("details.received"),
      cell: ({ createdAt }) =>
        formatRegistrationDate(createdAt, i18n.resolvedLanguage),
    },
    {
      id: "details",
      header: <span className="sr-only">{t("details.title")}</span>,
      cell: ({ id }) => (
        <Button size="sm" variant="secondary" onClick={() => setSelectedId(id)}>
          {t("review.view")}
        </Button>
      ),
    },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("review.title")}
        </h1>
        <div className="grid gap-1.5">
          <label htmlFor={filterId} className="text-sm font-medium">
            {t("review.status")}
          </label>
          <select
            id={filterId}
            value={status ?? ""}
            onChange={(event) => {
              const value = registrationStatus.safeParse(event.target.value);
              void navigate({ search: { status: value.data, page: 1 } });
            }}
            className="rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-slate-950 focus-visible:outline-2 focus-visible:outline-blue-700"
          >
            <option value="">{t("review.allStatuses")}</option>
            {registrationStatuses.map((option) => (
              <option key={option} value={option}>
                {t(`statuses.${option}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {list.isError ? (
        <div className="grid justify-items-start gap-3">
          <p role="alert" className="text-sm text-red-700">
            {t("errors.loadList")}
          </p>
          <Button variant="secondary" onClick={() => void list.refetch()}>
            {t("retry")}
          </Button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          rows={list.data?.data ?? []}
          getRowKey={({ id }) => id}
          caption={t("review.title")}
          loading={list.isPending}
          emptyMessage={t("review.empty")}
          pagination={
            list.data && {
              page,
              totalPages: list.data.meta.totalPages,
              onPageChange: (nextPage) =>
                void navigate({ search: { status, page: nextPage } }),
            }
          }
        />
      )}
      {selectedId ? (
        <RegistrationReviewDrawer
          key={selectedId}
          id={selectedId}
          onClose={() => setSelectedId(null)}
        />
      ) : null}
    </section>
  );
};
