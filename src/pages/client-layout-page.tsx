import { useNavigate, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { FormField } from "@/components/molecules/form-field";
import { LoadError } from "@/components/molecules/load-error";
import { LayoutTree } from "@/components/organisms/layout-tree";
import { NodeItemsPanel } from "@/components/organisms/node-items-panel";
import { useAuth } from "@/features/auth/auth-context";
import {
  layoutActionError,
  useLayoutAction,
  useLayoutTree,
} from "@/features/layout/api/use-layout";
import { firstLocationForm } from "@/features/layout/layout-forms";
import { findLayoutPath } from "@/features/layout/layout-model";
import { useFormValidation } from "@/lib/use-form-validation";

const FirstLocationForm = ({ clientId }: { clientId: string }) => {
  const { t } = useTranslation("layout");
  const mutation = useLayoutAction(clientId);
  const { field, validate } = useFormValidation(firstLocationForm(t), {
    name: "",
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
          mutation.mutate({
            type: "create",
            body: { type: "location", ...result.data },
          });
        }
      }}
    >
      <h2 className="text-lg font-semibold">{t("firstLocation")}</h2>
      <FormField
        {...field("name")}
        label={t("name")}
        disabled={mutation.isPending}
        required
      />
      <FormField
        {...field("address")}
        label={t("address")}
        disabled={mutation.isPending}
        required
      />
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <Button
        type="submit"
        loading={mutation.isPending}
        className="justify-self-start"
      >
        {t("addLocation")}
      </Button>
    </form>
  );
};

export const ClientLayoutPage = () => {
  const { t } = useTranslation("layout");
  const { user } = useAuth();
  const { nodeId } = useSearch({ from: "/dashboard-layout/client/layout" });
  const navigate = useNavigate({ from: "/client/layout" });
  const clientId = user?.orgId ?? null;
  const layout = useLayoutTree(clientId);
  const selected =
    nodeId && layout.data
      ? findLayoutPath(layout.data, nodeId)?.at(-1)
      : undefined;

  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      {!clientId ? (
        <p role="alert" className="text-sm text-red-700">
          {t("errors.load")}
        </p>
      ) : layout.isError ? (
        <LoadError
          message={t("errors.load")}
          onRetry={() => void layout.refetch()}
        />
      ) : layout.isPending ? (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Spinner /> {t("loading")}
        </p>
      ) : layout.data.length > 0 ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
          <LayoutTree
            key={clientId}
            nodes={layout.data}
            clientId={clientId}
            activeNodeId={selected?.id}
            onSelectNode={(id) =>
              void navigate({ search: { nodeId: id }, replace: true })
            }
          />
          {selected ? (
            <NodeItemsPanel
              key={clientId + ":" + selected.id}
              clientId={clientId}
              node={selected}
            />
          ) : (
            <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <h2 className="text-lg font-semibold">{t("items.title")}</h2>
              <p className="text-sm text-slate-600">{t("items.selectNode")}</p>
            </section>
          )}
        </div>
      ) : (
        <FirstLocationForm key={clientId} clientId={clientId} />
      )}
    </section>
  );
};
