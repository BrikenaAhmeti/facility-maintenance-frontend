import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { ClientIdField } from "@/components/molecules/client-id-field";
import { FormDialog } from "@/components/molecules/form-dialog";
import { FormField } from "@/components/molecules/form-field";
import { LoadError } from "@/components/molecules/load-error";
import { SelectField } from "@/components/molecules/select-field";
import { TextareaField } from "@/components/molecules/textarea-field";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { useCatalogCategories } from "@/features/catalog/api/use-catalog";
import { catalogName } from "@/features/catalog/catalog-model";
import { clientId, type Client } from "@/features/clients/client-model";
import { useNodeItems } from "@/features/items/api/use-items";
import { useLayoutTree } from "@/features/layout/api/use-layout";
import {
  findLayoutPath,
  type LayoutNode,
} from "@/features/layout/layout-model";
import { useChangePreventiveVisit } from "@/features/scheduling/api/use-preventive-visits";
import {
  localVisitTime,
  preventiveProblem,
  preventiveVisitForm,
  type PreventiveVisit,
  type PreventiveVisitChange,
} from "@/features/scheduling/preventive-model";
import { workOrderPriorities } from "@/features/work-orders/work-order-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

const coveredPlaces = (
  nodes: LayoutNode[],
  parent = "",
): { id: string; path: string }[] =>
  nodes.flatMap((node) => {
    const path = parent ? parent + " / " + node.name : node.name;
    return [
      ...(node.effectiveCovered ? [{ id: node.id, path }] : []),
      ...coveredPlaces(node.children, path),
    ];
  });

const targetFields = (visit?: PreventiveVisit) => ({
  target: visit?.report.itemId ? "item" : "place",
  nodeId: visit?.report.nodeId ?? "",
  itemId: visit?.report.itemId ?? "",
  category: visit?.report.category ?? "",
});

export const PreventiveVisitDialog = ({
  user,
  clients,
  listedClient,
  visit,
  onClose,
}: {
  user: CurrentUser;
  clients: Client[];
  listedClient?: string;
  visit?: PreventiveVisit;
  onClose: () => void;
}) => {
  const { t, i18n } = useTranslation("preventive");
  const { t: orders } = useTranslation("work-orders");
  const { t: common } = useTranslation("common");
  const toast = useToast();
  const [clientInput, setClientInput] = useState(listedClient ?? "");
  const [choosingTarget, setChoosingTarget] = useState(!visit);
  const form = useFormValidation(
    preventiveVisitForm(t, orders, visit?.report),
    {
      ...targetFields(visit),
      title: visit?.report.title ?? "",
      description: visit?.report.description ?? "",
      priority: visit?.report.priority ?? "normal",
      intervalDays: String(visit?.intervalDays ?? 30),
      nextRunAt: visit ? localVisitTime(visit.nextRunAt) : "",
    },
  );
  const activeClient =
    user.orgId ??
    visit?.clientId ??
    clientId.safeParse(clientInput.trim()).data ??
    null;
  const layout = useLayoutTree(choosingTarget ? activeClient : null);
  const { nodeId, itemId, category, target } = form.values;
  const node = layout.data && findLayoutPath(layout.data, nodeId)?.at(-1);
  const isItem = target === "item";
  const items = useNodeItems(
    activeClient,
    isItem && node?.effectiveCovered ? node.id : undefined,
  );
  const categories = useCatalogCategories(
    choosingTarget && !isItem && Boolean(node?.effectiveCovered),
  );
  const targetQuery = isItem ? items : categories;
  const targetOptions = isItem
    ? items.data
    : categories.data?.map((category) => ({
        id: category.code,
        name: catalogName(category, i18n.resolvedLanguage),
      }));
  const places = coveredPlaces(layout.data ?? []);
  const change = useChangePreventiveVisit();
  const selected =
    !choosingTarget ||
    (node?.effectiveCovered &&
      (isItem
        ? items.data?.some(({ id }) => id === itemId)
        : categories.data?.some(({ code }) => code === category)));

  const chooseNode = (value: string) => {
    form.setValue("nodeId", value);
    form.setValue("itemId", "");
    form.setValue("category", "");
  };
  const restoreTarget = () => {
    const { target, nodeId, itemId, category } = targetFields(visit);
    form.setValue("target", target);
    form.setValue("nodeId", nodeId);
    form.setValue("itemId", itemId);
    form.setValue("category", category);
    setChoosingTarget(false);
  };
  const save = () => {
    const parsed = form.validate();
    if (!activeClient || !selected || !parsed.success) return;
    const { intervalDays, nextRunAt, ...report } = parsed.data;
    let action: PreventiveVisitChange = {
      type: "create",
      body: { ...report, intervalDays, nextRunAt },
    };
    if (visit) {
      const old = visit.report;
      const changedTarget =
        "itemId" in report
          ? old.itemId !== report.itemId
          : old.nodeId !== report.nodeId || old.category !== report.category;
      const changedReport =
        old.title !== report.title ||
        old.description !== report.description ||
        old.priority !== report.priority ||
        changedTarget;
      const body = {
        ...(changedReport && { report }),
        ...(intervalDays !== visit.intervalDays && { intervalDays }),
        ...(form.values.nextRunAt !== localVisitTime(visit.nextRunAt) && {
          nextRunAt,
        }),
      };
      if (Object.keys(body).length === 0) {
        onClose();
        return;
      }
      action = { type: "update", id: visit.id, body };
    }
    change.mutate(action, {
      onSuccess: () => {
        toast({ message: t("saved"), tone: "success" });
        onClose();
      },
    });
  };
  const error = change.error instanceof ApiError ? change.error : undefined;

  return (
    <FormDialog
      title={t(visit ? "edit" : "create")}
      submitLabel={t("save")}
      pending={change.isPending}
      disabled={!selected || !activeClient}
      onClose={onClose}
      onSubmit={save}
    >
      <fieldset className="min-w-0 space-y-4" disabled={change.isPending}>
        {!user.orgId && !visit && (
          <ClientIdField
            label={t("clientId")}
            clients={clients}
            value={clientInput}
            error={
              clientInput.trim() && !activeClient
                ? t("errors.clientId")
                : undefined
            }
            onChange={(event) => {
              setClientInput(event.currentTarget.value);
              chooseNode("");
            }}
          />
        )}
        {visit && (
          <section className="space-y-2">
            <p className="text-sm wrap-anywhere">
              {t(visit.report.itemId ? "item" : "place")} ·{" "}
              {visit.report.itemId ?? visit.report.nodeId}
            </p>
            <Button
              size="sm"
              variant="secondary"
              onClick={
                choosingTarget ? restoreTarget : () => setChoosingTarget(true)
              }
            >
              {t(choosingTarget ? "keepTarget" : "changeTarget")}
            </Button>
          </section>
        )}
        {choosingTarget &&
          activeClient &&
          (layout.isError ? (
            <LoadError
              message={orders("report.errors.layout")}
              onRetry={() => void layout.refetch()}
            />
          ) : layout.isPending ? (
            <p role="status" className="text-sm">
              {common("table.loading")}
            </p>
          ) : places.length === 0 ? (
            <p className="text-sm">{t("noPlaces")}</p>
          ) : (
            <div className="space-y-3">
              <SelectField
                label={t("coveredPlace")}
                value={nodeId}
                onChange={(event) => chooseNode(event.currentTarget.value)}
              >
                <option value="">{t("choosePlace")}</option>
                {places.map(({ id, path }) => (
                  <option key={id} value={id}>
                    {path}
                  </option>
                ))}
              </SelectField>
              {node?.effectiveCovered && (
                <>
                  <SelectField label={t("target")} {...form.field("target")}>
                    <option value="place">{t("place")}</option>
                    <option value="item">{t("item")}</option>
                  </SelectField>
                  {targetQuery.isError ? (
                    <LoadError
                      message={orders(
                        isItem
                          ? "report.errors.items"
                          : "report.errors.categories",
                      )}
                      onRetry={() => void targetQuery.refetch()}
                    />
                  ) : targetQuery.isPending ? (
                    <p role="status" className="text-sm">
                      {common("table.loading")}
                    </p>
                  ) : !targetOptions?.length ? (
                    <p className="text-sm">
                      {orders(
                        isItem ? "report.emptyItems" : "report.emptyCategories",
                      )}
                    </p>
                  ) : (
                    <SelectField
                      label={isItem ? t("item") : orders("list.category")}
                      {...form.field(isItem ? "itemId" : "category")}
                    >
                      <option value="">
                        {isItem
                          ? t("chooseItem")
                          : orders("report.chooseCategory")}
                      </option>
                      {targetOptions.map(({ id, name }) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </SelectField>
                  )}
                </>
              )}
            </div>
          ))}
        <FormField
          label={orders("report.fields.title")}
          maxLength={160}
          {...form.field("title")}
        />
        <TextareaField
          label={orders("report.fields.description")}
          rows={3}
          maxLength={5000}
          {...form.field("description")}
        />
        <SelectField
          label={orders("report.fields.priority")}
          {...form.field("priority")}
        >
          {workOrderPriorities.map((priority) => (
            <option key={priority} value={priority}>
              {common(`priority.${priority}`)}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            label={t("intervalDays")}
            type="number"
            min={1}
            max={3650}
            {...form.field("intervalDays")}
          />
          <FormField
            label={t("nextRunLocal")}
            type="datetime-local"
            {...form.field("nextRunAt")}
          />
        </div>
        {change.error && (
          <p role="alert" className="text-sm text-red-700">
            {t(
              preventiveProblem(error?.code) ??
                (error?.statusCode === 403
                  ? "errors.forbidden"
                  : "errors.save"),
            )}
          </p>
        )}
      </fieldset>
    </FormDialog>
  );
};
