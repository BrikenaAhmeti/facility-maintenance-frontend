import { Link, Navigate, useParams, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { LoadError } from "@/components/molecules/load-error";
import { StatusBadge } from "@/components/molecules/status-badge";
import { CashPaymentForm } from "@/components/organisms/cash-payment-form";
import { CashPermissions } from "@/components/organisms/cash-permissions";
import {
  ClientChangeDialog,
  ClientFormDialog,
  type ClientChange,
} from "@/components/organisms/client-dialogs";
import { PeopleTable } from "@/components/organisms/people-table";
import {
  OrganizationBilling,
  SubscriptionBilling,
} from "@/components/organisms/subscription-billing";
import { useAuth } from "@/features/auth/auth-context";
import { roleHomes } from "@/features/auth/roles";
import { useClient } from "@/features/clients/api/use-clients";
import { clientId, type Client } from "@/features/clients/client-model";
import { ApiError } from "@/lib/api-client";

const ClientDetails = ({ client }: { client: Client }) => {
  const { t } = useTranslation("management");
  const { t: registration } = useTranslation("registration");
  const { t: billing } = useTranslation("billing");
  const [dialog, setDialog] = useState<"edit" | ClientChange | null>(null);
  const suspended = client.status === "suspended";
  const manualHold =
    client.manualHold ?? (suspended && !client.billingSuspendedAt);
  const details = [
    {
      name: registration("clientType"),
      value: registration(`clientTypes.${client.type}.label`),
    },
    {
      name: registration("maintenanceMode"),
      value: registration(`maintenanceModes.${client.maintenanceMode}.label`),
    },
    {
      name: t("fields.status"),
      value: (
        <div className="flex flex-wrap gap-2">
          <StatusBadge tone={suspended ? "warning" : "success"}>
            {t(`statuses.${client.status}`)}
          </StatusBadge>
          {manualHold && (
            <StatusBadge tone="warning">{billing("manualHold")}</StatusBadge>
          )}
          {client.billingSuspendedAt && (
            <StatusBadge tone="warning">{billing("billingHold")}</StatusBadge>
          )}
        </div>
      ),
    },
    ...(client.type === "business" && client.businessNumber
      ? [{ name: registration("companyNumber"), value: client.businessNumber }]
      : []),
    ...(client.type === "building"
      ? [
          { name: registration("buildingName"), value: client.buildingName },
          { name: registration("unitCount"), value: client.unitCount },
        ]
      : []),
  ];

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">
        {client.name}
      </h1>
      <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">{t("clients.details")}</h2>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setDialog("edit")}
            >
              {t("clients.edit")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                setDialog({
                  type: "mode",
                  maintenanceMode:
                    client.maintenanceMode === "self" ? "managed" : "self",
                })
              }
            >
              {t("clients.changeMode")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                setDialog({
                  type: "status",
                  status: manualHold ? "active" : "suspended",
                })
              }
            >
              {billing(manualHold ? "releaseHold" : "applyHold")}
            </Button>
          </div>
        </div>
        <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {details.map(({ name, value }) =>
            value == null ? null : (
              <div key={name} className="space-y-1">
                <dt className="font-medium text-slate-600">{name}</dt>
                <dd className="wrap-anywhere">{value}</dd>
              </div>
            ),
          )}
        </dl>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{billing("title")}</h2>
        <OrganizationBilling key={client.id} organizationId={client.id} admin />
      </section>
      <CashPermissions />
      <section className="space-y-3">
        <h2 className="font-semibold">{t("clients.users")}</h2>
        <PeopleTable caption={t("clients.users")} orgId={client.id} />
      </section>
      {dialog === "edit" && (
        <ClientFormDialog client={client} onClose={() => setDialog(null)} />
      )}
      {dialog && dialog !== "edit" && (
        <ClientChangeDialog
          client={client}
          change={dialog}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
};

const ClientRecord = ({ id }: { id: string }) => {
  const { t } = useTranslation("management");
  const { t: common } = useTranslation("common");
  const client = useClient(id);
  if (client.isPending) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm">
        <Spinner /> {common("table.loading")}
      </p>
    );
  }
  if (client.isError) {
    if (client.error instanceof ApiError && client.error.statusCode === 404) {
      return <p role="alert">{t("clients.notFound")}</p>;
    }
    return (
      <LoadError
        message={t("errors.loadClient")}
        onRetry={() => void client.refetch()}
      />
    );
  }
  return <ClientDetails client={client.data} />;
};

export const ClientDetailPage = () => {
  const { t } = useTranslation("management");
  const { t: billing } = useTranslation("billing");
  const { user } = useAuth();
  const { id } = useParams({ from: "/dashboard-layout/admin/clients/$id" });
  const { pending, cash } = useSearch({
    from: "/dashboard-layout/admin/clients/$id",
  });
  const valid = clientId.safeParse(id).success;
  if (!user) return <Navigate to="/login" replace />;
  const admin = user.role === "platform_admin";
  const canRecord =
    admin || user.role === "dispatcher" || user.role === "our_technician";
  if ((!admin && !cash) || !canRecord)
    return <Navigate to={roleHomes[user.role]} replace />;
  return (
    <div className="space-y-5">
      {admin && (
        <Link
          to="/admin/clients"
          className="inline-block rounded-sm text-sm font-semibold text-blue-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-blue-700"
        >
          {t("clients.back")}
        </Link>
      )}
      {!valid ? (
        <p role="alert">{t("clients.notFound")}</p>
      ) : cash ? (
        <CashPaymentForm key={id} subscriptionId={id} />
      ) : pending ? (
        <>
          <h1 className="text-2xl font-semibold">{billing("pendingClient")}</h1>
          <SubscriptionBilling key={id} id={id} admin pendingClient />
        </>
      ) : (
        <ClientRecord key={id} id={id} />
      )}
    </div>
  );
};
