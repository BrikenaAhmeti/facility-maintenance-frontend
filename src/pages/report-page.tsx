import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { FormField } from "@/components/molecules/form-field";
import { LoadError } from "@/components/molecules/load-error";
import { ReportPhotos } from "@/components/molecules/report-photos";
import { SelectField } from "@/components/molecules/select-field";
import { TextareaField } from "@/components/molecules/textarea-field";
import { LayoutTree } from "@/components/organisms/layout-tree";
import { useAuth } from "@/features/auth/auth-context";
import { useCatalogCategories } from "@/features/catalog/api/use-catalog";
import { catalogName } from "@/features/catalog/catalog-model";
import { clientId as clientIdSchema } from "@/features/clients/client-model";
import { useNodeItems } from "@/features/items/api/use-items";
import { useLayoutTree } from "@/features/layout/api/use-layout";
import { findLayoutPath } from "@/features/layout/layout-model";
import { useReportWorkOrder } from "@/features/work-orders/api/use-report-work-order";
import { reportFormSchema } from "@/features/work-orders/report-form";
import { workOrderPriorities } from "@/features/work-orders/work-order-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

const initialReport = {
  target: "item",
  nodeId: "",
  itemId: "",
  category: "",
  title: "",
  description: "",
  priority: "normal",
};
const panel =
  "space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";

const ReportChoice = ({
  value,
  label,
  checked,
  onSelect,
}: {
  value: string;
  label: string;
  checked: boolean;
  onSelect: () => void;
}) => (
  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm wrap-anywhere has-checked:border-blue-700 has-checked:bg-blue-50">
    <input
      type="radio"
      name="reportTarget"
      value={value}
      className="shrink-0 accent-blue-700"
      checked={checked}
      onChange={onSelect}
    />
    {label}
  </label>
);

export const ReportPage = () => {
  const { user } = useAuth();
  const { t, i18n } = useTranslation("work-orders");
  const { t: common } = useTranslation("common");
  const urgentId = useId();
  const [clientInput, setClientInput] = useState("");
  const [clientTouched, setClientTouched] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const form = useFormValidation(reportFormSchema(t), initialReport);
  const { nodeId, itemId, target } = form.values;
  const report = useReportWorkOrder();
  const clientId =
    user?.orgId ?? clientIdSchema.safeParse(clientInput.trim()).data ?? null;
  const layout = useLayoutTree(clientId);
  const node =
    nodeId && layout.data
      ? findLayoutPath(layout.data, nodeId)?.at(-1)
      : undefined;
  const items = useNodeItems(
    clientId,
    node?.effectiveCovered ? node.id : undefined,
  );
  const placing = target === "place";
  const categories = useCatalogCategories(
    placing && Boolean(node?.effectiveCovered),
  );
  const selected =
    node?.effectiveCovered &&
    (placing || items.data?.some(({ id }) => id === itemId));
  const urgent = form.values.priority === "urgent";
  const pending = report.creating || report.uploading;

  const selectNode = (id = "") => {
    if (id === nodeId) return;
    form.setValue("nodeId", id);
    form.setValue("target", "item");
    form.setValue("itemId", "");
    form.setValue("category", "");
    report.clearError();
  };

  const startAnother = () => {
    report.reset();
    form.reset(initialReport);
    setPhotos([]);
  };

  const errorMessage = (() => {
    if (report.error instanceof ApiError) {
      switch (report.error.code) {
        case "ITEM_NOT_COVERED":
          return t("report.errors.itemNotCovered");
        case "NODE_NOT_COVERED":
          return t("report.uncoveredLocation");
        case "CATEGORY_NOT_COVERED":
          return t("report.errors.categoryNotCovered");
        case "WORK_ORDER_SITE_INACTIVE":
        case "CLIENT_PLAN_REQUIRED":
          return t("report.errors.inactiveSite");
        case "CLIENT_PLAN_UNAVAILABLE":
        case "PROPERTY_SNAPSHOT_UNAVAILABLE":
          return t("report.errors.syncing");
      }
    }
    return t("report.errors.submit");
  })();

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("report.title")}
      </h1>
      {report.result ? (
        <section className={panel}>
          <h2 className="text-lg font-semibold">{t("report.created")}</h2>
          {report.uploading ? (
            <p className="text-lg font-semibold">
              {report.result.order.number}
            </p>
          ) : (
            <Link
              to="/work-orders/$id"
              params={{ id: report.result.order.id }}
              className="inline-flex rounded-sm text-lg font-semibold text-blue-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-blue-700"
            >
              {report.result.order.number}
            </Link>
          )}
          {report.uploading && (
            <p role="status" className="flex items-center gap-2 text-sm">
              <Spinner />
              {t("report.photos.uploading")}
            </p>
          )}
          {report.result.failedPhotos.length > 0 && !report.uploading && (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-red-700">
                {t("report.photos.failed", {
                  count: report.result.failedPhotos.length,
                })}
              </p>
              <Button
                variant="secondary"
                onClick={() => void report.retryPhotos()}
              >
                {t("report.photos.retry")}
              </Button>
            </div>
          )}
          <Button
            variant="secondary"
            className="flex"
            disabled={pending}
            onClick={startAnother}
          >
            {t("report.another")}
          </Button>
        </section>
      ) : (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!selected || pending) return;
            const valid = form.validate();
            if (valid.success && (!placing || categories.data?.length))
              void report.submit(valid.data, photos);
          }}
        >
          <fieldset disabled={pending} className="min-w-0 space-y-5">
            {!user?.orgId && (
              <section className={panel}>
                <FormField
                  label={t("report.clientId")}
                  value={clientInput}
                  autoComplete="off"
                  error={
                    clientTouched && !clientId
                      ? t("report.errors.clientId")
                      : undefined
                  }
                  onBlur={() => setClientTouched(true)}
                  onChange={(event) => {
                    setClientInput(event.currentTarget.value);
                    selectNode(undefined);
                  }}
                />
              </section>
            )}
            {clientId && (
              <section className="space-y-3">
                <h2 className="text-lg font-semibold">
                  {t("report.chooseTarget")}
                </h2>
                {layout.isPending ? (
                  <p role="status" className="flex items-center gap-2 text-sm">
                    <Spinner />
                    {common("table.loading")}
                  </p>
                ) : layout.isError ? (
                  <LoadError
                    message={t("report.errors.layout")}
                    onRetry={() => void layout.refetch()}
                  />
                ) : layout.data.length === 0 ? (
                  <p className="text-sm text-slate-600">
                    {t("report.emptyLayout")}
                  </p>
                ) : (
                  <div className="grid items-start gap-3 md:grid-cols-2">
                    <LayoutTree
                      nodes={layout.data}
                      activeNodeId={nodeId}
                      clientId={clientId}
                      readOnly
                      onSelectNode={selectNode}
                    />
                    <div className={panel}>
                      <h3 className="font-semibold wrap-anywhere">
                        {node?.name ?? t("report.items")}
                      </h3>
                      {!node ? (
                        <p className="text-sm text-slate-600">
                          {t("report.chooseLocation")}
                        </p>
                      ) : !node.effectiveCovered ? (
                        <p className="text-sm text-slate-600">
                          {t("report.uncoveredLocation")}
                        </p>
                      ) : (
                        <fieldset className="grid gap-2">
                          <legend className="sr-only">
                            {t("report.chooseTarget")}
                          </legend>
                          <ReportChoice
                            value="place"
                            label={t("report.reportPlace")}
                            checked={placing}
                            onSelect={() => {
                              form.setValue("target", "place");
                              report.clearError();
                            }}
                          />
                          {placing &&
                            (categories.isError ? (
                              <LoadError
                                message={t("report.errors.categories")}
                                onRetry={() => void categories.refetch()}
                              />
                            ) : categories.isPending ? (
                              <p
                                role="status"
                                className="flex items-center gap-2 text-sm"
                              >
                                <Spinner /> {common("table.loading")}
                              </p>
                            ) : categories.data.length === 0 ? (
                              <p className="text-sm text-slate-600">
                                {t("report.emptyCategories")}
                              </p>
                            ) : (
                              <SelectField
                                {...form.field("category")}
                                label={t("list.category")}
                                onChange={(event) => {
                                  form.setValue(
                                    "category",
                                    event.currentTarget.value,
                                  );
                                  report.clearError();
                                }}
                                required
                              >
                                <option value="" disabled>
                                  {t("report.chooseCategory")}
                                </option>
                                {categories.data.map((category) => (
                                  <option
                                    key={category.code}
                                    value={category.code}
                                  >
                                    {catalogName(
                                      category,
                                      i18n.resolvedLanguage,
                                    )}
                                  </option>
                                ))}
                              </SelectField>
                            ))}
                          {items.isError ? (
                            <LoadError
                              message={t("report.errors.items")}
                              onRetry={() => void items.refetch()}
                            />
                          ) : items.isPending ? (
                            <p
                              role="status"
                              className="flex items-center gap-2 text-sm"
                            >
                              <Spinner /> {common("table.loading")}
                            </p>
                          ) : items.data.length === 0 ? (
                            <p className="text-sm text-slate-600">
                              {t("report.emptyItems")}
                            </p>
                          ) : (
                            items.data.map(({ id, name }) => (
                              <ReportChoice
                                key={id}
                                value={id}
                                label={name}
                                checked={!placing && itemId === id}
                                onSelect={() => {
                                  form.setValue("target", "item");
                                  form.setValue("itemId", id);
                                  report.clearError();
                                }}
                              />
                            ))
                          )}
                        </fieldset>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}
            {selected && (
              <section className={panel}>
                <FormField
                  label={t("report.fields.title")}
                  maxLength={160}
                  {...form.field("title")}
                />
                <TextareaField
                  label={t("report.fields.description")}
                  rows={4}
                  maxLength={5000}
                  {...form.field("description")}
                />
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium text-slate-900">
                    {t("report.fields.priority")}
                  </legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {workOrderPriorities.map((priority) => (
                      <label
                        key={priority}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium ${priority === "urgent" ? "border-red-300 text-red-800 has-checked:border-red-700 has-checked:bg-red-50" : "border-slate-200 text-slate-800 has-checked:border-blue-700 has-checked:bg-blue-50"}`}
                      >
                        <input
                          type="radio"
                          name="priority"
                          value={priority}
                          checked={form.values.priority === priority}
                          aria-describedby={
                            priority === "urgent" && urgent
                              ? urgentId
                              : undefined
                          }
                          className={
                            priority === "urgent"
                              ? "accent-red-700"
                              : "accent-blue-700"
                          }
                          onChange={() => form.setValue("priority", priority)}
                        />
                        {common(`priority.${priority}`)}
                      </label>
                    ))}
                  </div>
                  {urgent && (
                    <p
                      id={urgentId}
                      role="status"
                      className="text-sm text-red-800"
                    >
                      {t("report.urgentWarning")}
                    </p>
                  )}
                </fieldset>
                <ReportPhotos photos={photos} onChange={setPhotos} />
                {report.error && (
                  <p role="alert" className="text-sm text-red-700">
                    {errorMessage}
                  </p>
                )}
                <Button
                  type="submit"
                  loading={pending}
                  disabled={placing && !categories.data?.length}
                >
                  {t(
                    report.uploading
                      ? "report.photos.uploading"
                      : "report.submit",
                  )}
                </Button>
              </section>
            )}
          </fieldset>
        </form>
      )}
    </div>
  );
};
