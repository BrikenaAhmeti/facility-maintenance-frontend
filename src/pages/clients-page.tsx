import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { LoadError } from "@/components/molecules/load-error";
import { StatusBadge } from "@/components/molecules/status-badge";
import { ClientFormDialog } from "@/components/organisms/client-dialogs";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/organisms/data-table";
import { useClientPage } from "@/features/clients/api/use-clients";
import { clientSearchSchema } from "@/features/clients/client-forms";
import type { Client } from "@/features/clients/client-model";
import { useFormValidation } from "@/lib/use-form-validation";

export const ClientsPage = () => {
  const { t } = useTranslation("management");
  const { t: registration } = useTranslation("registration");
  const navigate = useNavigate({ from: "/admin/clients" });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const { field, validate } = useFormValidation(clientSearchSchema(t), {
    search: "",
  });
  const clients = useClientPage(page, search);
  const columns: DataTableColumn<Client>[] = [
    {
      id: "name",
      header: t("fields.name"),
      cell: ({ id, name }) => (
        <Link
          to="/admin/clients/$id"
          params={{ id }}
          className="rounded-sm font-semibold text-blue-800 wrap-anywhere underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-blue-700"
        >
          {name}
        </Link>
      ),
    },
    {
      id: "type",
      header: registration("clientType"),
      cell: ({ type }) => registration(`clientTypes.${type}.label`),
    },
    {
      id: "mode",
      header: registration("maintenanceMode"),
      cell: ({ maintenanceMode }) =>
        registration(`maintenanceModes.${maintenanceMode}.label`),
    },
    {
      id: "status",
      header: t("fields.status"),
      cell: ({ status }) => (
        <StatusBadge tone={status === "active" ? "success" : "warning"}>
          {t(`statuses.${status}`)}
        </StatusBadge>
      ),
    },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("clients.title")}
        </h1>
        <Button onClick={() => setCreating(true)}>{t("clients.create")}</Button>
      </div>
      <form
        className="flex flex-wrap items-start gap-2"
        role="search"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const result = validate();
          if (!result.success) return;
          setPage(1);
          setSearch(result.data.search);
        }}
      >
        <div className="w-full max-w-sm">
          <FormField
            {...field("search")}
            label={t("clients.search")}
            type="search"
          />
        </div>
        <Button type="submit" variant="secondary" className="mt-6">
          {t("actions.search")}
        </Button>
      </form>
      {clients.isError ? (
        <LoadError
          message={t("errors.loadClients")}
          onRetry={() => void clients.refetch()}
        />
      ) : (
        <DataTable
          caption={t("clients.title")}
          columns={columns}
          rows={clients.data?.data ?? []}
          getRowKey={({ id }) => id}
          loading={clients.isPending}
          emptyMessage={t("clients.empty")}
          pagination={
            clients.data && {
              page,
              totalPages: clients.data.meta.totalPages,
              onPageChange: setPage,
            }
          }
        />
      )}
      {creating && (
        <ClientFormDialog
          onClose={() => setCreating(false)}
          onCreated={(created) =>
            void navigate({
              to: "/admin/clients/$id",
              params: {
                id:
                  created.status === "awaiting_payment"
                    ? created.subscriptionId
                    : created.id,
              },
              search: {
                pending: created.status === "awaiting_payment" || undefined,
              },
            })
          }
        />
      )}
    </section>
  );
};
