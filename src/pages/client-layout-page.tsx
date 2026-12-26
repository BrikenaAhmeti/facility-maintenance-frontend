import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { FormField } from "@/components/molecules/form-field";
import { LoadError } from "@/components/molecules/load-error";
import { LayoutTree } from "@/components/organisms/layout-tree";
import { NodeItemsPanel } from "@/components/organisms/node-items-panel";
import { SharedIssues } from "@/components/organisms/shared-issues";
import { useAuth } from "@/features/auth/auth-context";
import {
  layoutActionError,
  useLayoutAction,
  useLayoutTree,
} from "@/features/layout/api/use-layout";
import { firstLocationForm } from "@/features/layout/layout-forms";
import {
  findLayoutPath,
  layoutUsage,
  type LayoutNode,
} from "@/features/layout/layout-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

type LocationFormProps = {
  clientId: string;
  first: boolean;
  onCreated: () => void;
  onCancel?: () => void;
};

const PaidLocationForm = ({
  clientId,
  first,
  onCreated,
  onCancel,
}: LocationFormProps) => {
  const { t } = useTranslation("layout");
  const { t: common } = useTranslation("common");
  const mutation = useLayoutAction(clientId);
  const { field, validate } = useFormValidation(firstLocationForm(t), {
    name: "",
    city: "",
    address: "",
  });
  const error = layoutActionError(t, mutation.error, "create");

  return (
    <form
      className="grid max-w-md gap-4 rounded-xl border border-slate-200 bg-white p-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (mutation.isPending) return;
        const result = validate();
        if (result.success) {
          mutation.mutate(
            { type: "create", body: { type: "location", ...result.data } },
            { onSuccess: onCreated },
          );
        }
      }}
    >
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">
          {t(first ? "firstLocation" : "addLocation")}
        </h2>
        <p className="text-sm text-slate-600">{t("paidAddressHint")}</p>
      </div>
      <fieldset className="grid gap-4" disabled={mutation.isPending}>
        <FormField {...field("name")} label={t("name")} required />
        <FormField {...field("city")} label={t("city")} required />
        <FormField {...field("address")} label={t("address")} required />
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" loading={mutation.isPending}>
          {t("addLocation")}
        </Button>
        {onCancel && (
          <Button
            variant="secondary"
            onClick={onCancel}
            disabled={mutation.isPending}
          >
            {common("dialog.cancel")}
          </Button>
        )}
      </div>
    </form>
  );
};

const LayoutUsage = ({ nodes }: { nodes: LayoutNode[] }) => {
  const { t, i18n } = useTranslation("layout");
  const usage = layoutUsage(nodes);
  const format = new Intl.NumberFormat(i18n.resolvedLanguage);
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-brand-border bg-brand-surface p-4">
      <h2 className="font-semibold">{t("usage.title")}</h2>
      <dl className="flex flex-wrap gap-x-6 gap-y-2">
        {(["sites", "nodes", "coveredUnits"] as const).map((key) => (
          <div key={key}>
            <dt className="text-sm text-slate-600">{t(`usage.${key}`)}</dt>
            <dd className="font-semibold tabular-nums">
              {format.format(usage[key])}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

export const ClientLayoutPage = () => {
  const { t } = useTranslation("layout");
  const { user } = useAuth();
  const { nodeId, tab, setup } = useSearch({
    from: "/dashboard-layout/client/layout",
  });
  const navigate = useNavigate({ from: "/client/layout" });
  const [addingLocation, setAddingLocation] = useState(false);
  const clientId = user?.orgId ?? null;
  const readOnly = user?.role !== "client_admin";
  const layout = useLayoutTree(
    tab === "shared" ? null : clientId,
    setup === true && !readOnly,
  );
  const layoutStatus =
    layout.error instanceof ApiError ? layout.error.statusCode : undefined;
  const selected =
    nodeId && layout.data
      ? findLayoutPath(layout.data, nodeId)?.at(-1)
      : undefined;
  const tabClass = (active: boolean) =>
    `rounded-sm border-b-2 px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep ${active ? "border-brand-deep text-brand-deep" : "border-transparent text-slate-600 hover:text-brand-deep"}`;

  useEffect(() => {
    if (setup && layout.isSuccess) {
      void navigate({ search: { nodeId, tab }, replace: true });
    }
  }, [layout.isSuccess, navigate, nodeId, setup, tab]);

  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      {clientId && (
        <nav
          aria-label={t("views.label")}
          className="flex flex-wrap gap-2 border-b border-brand-border"
        >
          <Link
            to="/client/layout"
            search={{ nodeId, tab: undefined }}
            activeOptions={{ exact: true, explicitUndefined: true }}
            className={tabClass(tab !== "shared")}
            aria-current={tab !== "shared" ? "page" : undefined}
          >
            {t("views.layout")}
          </Link>
          <Link
            to="/client/layout"
            search={{ nodeId, tab: "shared" }}
            activeOptions={{ exact: true, explicitUndefined: true }}
            className={tabClass(tab === "shared")}
            aria-current={tab === "shared" ? "page" : undefined}
          >
            {t("shared.title")}
          </Link>
        </nav>
      )}
      {!clientId ? (
        <p role="alert" className="text-sm text-red-700">
          {t("errors.load")}
        </p>
      ) : tab === "shared" ? (
        <SharedIssues key={clientId} clientId={clientId} />
      ) : layout.isError ? (
        <LoadError
          message={t(
            layoutStatus === 403
              ? "errors.forbidden"
              : layoutStatus === 404
                ? "errors.notFound"
                : "errors.load",
          )}
          onRetry={() => void layout.refetch()}
        />
      ) : layout.isPending ? (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Spinner /> {t("loading")}
        </p>
      ) : (
        <>
          {!readOnly && (
            <>
              <LayoutUsage nodes={layout.data} />
              {layout.data.length === 0 || addingLocation ? (
                <PaidLocationForm
                  key={clientId}
                  clientId={clientId}
                  first={layout.data.length === 0}
                  onCreated={() => setAddingLocation(false)}
                  onCancel={
                    layout.data.length > 0
                      ? () => setAddingLocation(false)
                      : undefined
                  }
                />
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => setAddingLocation(true)}
                >
                  {t("addLocation")}
                </Button>
              )}
            </>
          )}
          {layout.data.length > 0 ? (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
              <LayoutTree
                key={clientId}
                nodes={layout.data}
                clientId={clientId}
                activeNodeId={selected?.id}
                readOnly={readOnly}
                onSelectNode={(id) =>
                  void navigate({ search: { nodeId: id }, replace: true })
                }
              />
              {selected ? (
                <NodeItemsPanel
                  key={clientId + ":" + selected.id}
                  clientId={clientId}
                  node={selected}
                  readOnly={readOnly}
                />
              ) : (
                <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                  <h2 className="text-lg font-semibold">{t("items.title")}</h2>
                  <p className="text-sm text-slate-600">
                    {t("items.selectNode")}
                  </p>
                </section>
              )}
            </div>
          ) : (
            readOnly && <p className="text-sm text-slate-600">{t("empty")}</p>
          )}
        </>
      )}
    </section>
  );
};
