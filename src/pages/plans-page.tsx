import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { ConfirmDialog } from "@/components/molecules/confirm-dialog";
import { LoadError } from "@/components/molecules/load-error";
import { DataTable } from "@/components/organisms/data-table";
import { PlanCatalogEntries } from "@/components/organisms/plan-catalog-entries";
import { PlanDraftEditor } from "@/components/organisms/plan-draft-editor";
import { PlanPublishDialog } from "@/components/organisms/plan-publish-dialog";
import {
  useCities,
  usePlanChange,
  usePlanVersions,
  useSegments,
} from "@/features/plans/api/use-plans";
import type { Plan, Segment } from "@/features/plans/plan-model";
import { ApiError } from "@/lib/api-client";

const sections = ["versions", "segments", "cities"] as const;
type PlanAction = { type: "publish" | "archive" | "delete"; id: string };

const PlanVersions = ({ segments }: { segments: Segment[] }) => {
  const { t } = useTranslation("plans");
  const showToast = useToast();
  const versions = usePlanVersions();
  const change = usePlanChange();
  const [editor, setEditor] = useState<{
    plan?: Plan;
    newVersion?: boolean;
  } | null>(null);
  const [action, setAction] = useState<PlanAction | null>(null);
  const rows = versions.data ?? [];
  const edited = action && rows.find(({ id }) => id === action.id);
  const published =
    edited &&
    rows.find(
      ({ code, status }) => code === edited.code && status === "published",
    );
  const closeAction = () => {
    setAction(null);
    change.reset();
  };
  const runAction = () => {
    if (!action || change.isPending) return;
    change.mutate(action, {
      onSuccess: () => {
        closeAction();
        showToast({ message: t(`success.${action.type}`), tone: "success" });
      },
    });
  };
  const errorCode =
    change.error instanceof ApiError ? change.error.code : undefined;
  const error = change.error
    ? t(
        errorCode === "PLAN_DRAFT_INCOMPLETE"
          ? "errors.incomplete"
          : errorCode === "SELF_PLAN_DISPATCH_NOT_ALLOWED"
            ? "errors.selfDispatch"
            : errorCode === "PLAN_VERSION_IMMUTABLE" ||
                errorCode === "PLAN_VERSION_SUPERSEDED"
              ? "errors.changed"
              : action?.type === "publish"
                ? "errors.publish"
                : "errors.changeStatus",
      )
    : undefined;

  if (editor) {
    return (
      <PlanDraftEditor
        {...editor}
        segments={segments}
        onClose={() => setEditor(null)}
      />
    );
  }

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold">{t("versions")}</h2>
        <Button onClick={() => setEditor({})}>{t("newPlan")}</Button>
      </div>
      {versions.isError ? (
        <LoadError
          message={t("errors.loadVersions")}
          onRetry={() => void versions.refetch()}
        />
      ) : (
        <DataTable
          caption={t("versions")}
          rows={rows}
          getRowKey={({ id }) => id}
          loading={versions.isPending}
          emptyMessage={t("emptyVersions")}
          columns={[
            {
              id: "name",
              header: t("fields.name"),
              cell: ({ name, code }) => (
                <div>
                  <div className="font-semibold">{name}</div>
                  <div className="text-slate-600">{code}</div>
                </div>
              ),
              sortValue: ({ name }) => name,
            },
            {
              id: "version",
              header: t("version"),
              cell: ({ version }) => version,
            },
            {
              id: "mode",
              header: t("fields.maintenanceMode"),
              cell: ({ maintenanceMode }) => t(`modes.${maintenanceMode}`),
            },
            {
              id: "status",
              header: t("status"),
              cell: ({ status }) => t(`statuses.${status}`),
            },
            {
              id: "actions",
              header: t("actions"),
              cell: (plan) => (
                <div className="flex flex-wrap gap-2">
                  {plan.status === "draft" ? (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setEditor({ plan })}
                      >
                        {t("editDraft")}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() =>
                          setAction({ type: "publish", id: plan.id })
                        }
                      >
                        {t("reviewPublish")}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setAction({ type: "delete", id: plan.id })
                        }
                      >
                        {t("delete")}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setEditor({ plan, newVersion: true })}
                      >
                        {t("newVersion")}
                      </Button>
                      {plan.status === "published" && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setAction({ type: "archive", id: plan.id })
                          }
                        >
                          {t("archive")}
                        </Button>
                      )}
                    </>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}
      {edited && action?.type === "publish" && (
        <PlanPublishDialog
          draft={edited}
          published={published || undefined}
          segments={segments}
          pending={change.isPending}
          error={error}
          onClose={closeAction}
          onPublish={runAction}
        />
      )}
      {edited && action && action.type !== "publish" && (
        <ConfirmDialog
          open
          title={t(action.type)}
          description={t(
            action.type === "archive" ? "confirmArchive" : "confirmDelete",
            {
              name: edited.name,
              version: edited.version,
            },
          )}
          confirmLabel={t(action.type)}
          destructive
          pending={change.isPending}
          error={error}
          onCancel={closeAction}
          onConfirm={runAction}
        />
      )}
    </section>
  );
};

export const PlansPage = () => {
  const { t } = useTranslation("plans");
  const [section, setSection] = useState<(typeof sections)[number]>("versions");
  const segments = useSegments();
  const cities = useCities();
  const catalog = section === "cities" ? cities : segments;

  return (
    <div className="mx-auto grid max-w-6xl gap-5">
      <h1 className="text-3xl font-semibold">{t("title")}</h1>
      <div className="flex flex-wrap gap-2">
        {sections.map((name) => (
          <Button
            key={name}
            size="sm"
            variant={name === section ? "primary" : "secondary"}
            aria-pressed={name === section}
            onClick={() => setSection(name)}
          >
            {t(name)}
          </Button>
        ))}
      </div>
      {catalog.isError ? (
        <LoadError
          message={t("errors.loadCatalog")}
          onRetry={() => void catalog.refetch()}
        />
      ) : catalog.isPending ? (
        <p role="status">{t("loadingCatalog")}</p>
      ) : section === "versions" ? (
        <PlanVersions segments={segments.data ?? []} />
      ) : (
        <PlanCatalogEntries
          key={section}
          catalog={section}
          entries={catalog.data ?? []}
        />
      )}
    </div>
  );
};
