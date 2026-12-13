import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { LoadError } from "@/components/molecules/load-error";
import { StatusBadge } from "@/components/molecules/status-badge";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/organisms/data-table";
import {
  DeactivateItemTypeDialog,
  ItemTypeFormDialog,
} from "@/components/organisms/item-type-dialogs";
import { useCatalog } from "@/features/catalog/api/use-catalog";
import { catalogName, type ItemType } from "@/features/catalog/catalog-model";

type CatalogDialog =
  { type: "create" } | { type: "rename" | "deactivate"; itemType: ItemType };

export const CatalogPage = () => {
  const { t, i18n } = useTranslation("catalog");
  const { t: common } = useTranslation("common");
  const { categories, itemTypes } = useCatalog();
  const [dialog, setDialog] = useState<CatalogDialog | null>(null);
  const closeDialog = () => setDialog(null);
  const groups = categories.data ?? [];
  const globalTypes =
    itemTypes.data?.filter(({ clientId }) => clientId === null) ?? [];
  const pending = categories.isPending || itemTypes.isPending;
  const failed = categories.isError || itemTypes.isError;
  const columns: DataTableColumn<ItemType>[] = [
    {
      id: "nameEn",
      header: t("nameEnglish"),
      cell: ({ name }) => (
        <span lang="en" className="wrap-anywhere">
          {name.en}
        </span>
      ),
      sortValue: ({ name }) => name.en,
    },
    {
      id: "nameSq",
      header: t("nameAlbanian"),
      cell: ({ name }) => (
        <span lang="sq" className="wrap-anywhere">
          {name.sq}
        </span>
      ),
      sortValue: ({ name }) => name.sq,
    },
    {
      id: "status",
      header: t("status"),
      cell: ({ active }) => (
        <StatusBadge tone={active ? "success" : "neutral"}>
          {t(active ? "active" : "inactive")}
        </StatusBadge>
      ),
    },
    {
      id: "actions",
      header: t("actions"),
      cell: (itemType) => (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setDialog({ type: "rename", itemType })}
          >
            {t("rename")}
          </Button>
          {itemType.active && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setDialog({ type: "deactivate", itemType })}
            >
              {t("deactivate")}
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <Button
          disabled={pending || failed || groups.length === 0}
          onClick={() => setDialog({ type: "create" })}
        >
          {t("create")}
        </Button>
      </div>
      {failed ? (
        <LoadError
          message={t("errors.load")}
          onRetry={() => {
            void categories.refetch();
            void itemTypes.refetch();
          }}
        />
      ) : pending ? (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Spinner /> {common("table.loading")}
        </p>
      ) : groups.length === 0 ? (
        <p className="text-sm text-slate-600">{t("emptyCategories")}</p>
      ) : (
        <div className="space-y-6">
          {groups.map((category) => {
            const label = catalogName(category, i18n.resolvedLanguage);
            return (
              <section key={category.code} className="space-y-2">
                <h2 className="font-semibold">{label}</h2>
                <DataTable
                  caption={label}
                  columns={columns}
                  rows={globalTypes.filter(
                    (itemType) => itemType.category === category.code,
                  )}
                  getRowKey={({ id }) => id}
                  emptyMessage={t("emptyTypes")}
                />
              </section>
            );
          })}
        </div>
      )}
      {dialog?.type === "create" && (
        <ItemTypeFormDialog categories={groups} onClose={closeDialog} />
      )}
      {dialog?.type === "rename" && (
        <ItemTypeFormDialog
          categories={groups}
          itemType={dialog.itemType}
          onClose={closeDialog}
        />
      )}
      {dialog?.type === "deactivate" && (
        <DeactivateItemTypeDialog
          itemType={dialog.itemType}
          onClose={closeDialog}
        />
      )}
    </section>
  );
};
