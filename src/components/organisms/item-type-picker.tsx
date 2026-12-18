import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { FormField } from "@/components/molecules/form-field";
import { LoadError } from "@/components/molecules/load-error";
import { StatusBadge } from "@/components/molecules/status-badge";
import { ItemTypeFormDialog } from "@/components/organisms/item-type-dialogs";
import {
  useCanCreateCustomType,
  useCatalog,
} from "@/features/catalog/api/use-catalog";
import {
  catalogName,
  type CatalogCategory,
  type ItemType,
} from "@/features/catalog/catalog-model";

const searchable = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const CustomTypeAction = ({
  categories,
  category,
  onCreated,
}: {
  categories: readonly CatalogCategory[];
  category?: string;
  onCreated: (itemType: ItemType) => void;
}) => {
  const { t } = useTranslation("catalog");
  const [creating, setCreating] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setCreating(true)}>
        {t("createCustom")}
      </Button>
      {creating &&
        createPortal(
          <ItemTypeFormDialog
            categories={categories}
            category={category}
            custom
            onClose={() => setCreating(false)}
            onSaved={onCreated}
          />,
          document.body,
        )}
    </>
  );
};

export const ItemTypePicker = ({
  value,
  onChange,
  disabled = false,
  globalOnly = false,
}: {
  value: string | null;
  onChange: (id: string) => void;
  disabled?: boolean;
  globalOnly?: boolean;
}) => {
  const { t, i18n } = useTranslation("catalog");
  const { t: common } = useTranslation("common");
  const groupId = useId();
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const { categories, itemTypes } = useCatalog();
  const canCreate = useCanCreateCustomType();

  if (categories.isError || itemTypes.isError) {
    return (
      <LoadError
        message={t("errors.load")}
        onRetry={() => {
          void categories.refetch();
          void itemTypes.refetch();
        }}
      />
    );
  }
  if (categories.isPending || itemTypes.isPending) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm">
        <Spinner /> {common("table.loading")}
      </p>
    );
  }

  const language = i18n.resolvedLanguage;
  const term = searchable(search);
  const tabs = [
    { code: "", label: t("picker.allCategories") },
    ...categories.data.map((entry) => ({
      code: entry.code,
      label: catalogName(entry, language),
    })),
  ];
  const choices = itemTypes.data.filter(
    (itemType) =>
      (!globalOnly || itemType.clientId === null) &&
      (itemType.active || itemType.id === value) &&
      (!category || itemType.category === category) &&
      (!term ||
        [itemType.name.en, itemType.name.sq].some((name) =>
          searchable(name).includes(term),
        )),
  );

  return (
    <div className="space-y-3">
      <fieldset className="flex flex-wrap gap-2" disabled={disabled}>
        <legend className="sr-only">{t("categories")}</legend>
        {tabs.map(({ code, label }) => (
          <label
            key={code}
            className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue-700 has-checked:border-blue-700 has-checked:bg-blue-50 has-checked:text-blue-900 has-disabled:cursor-default"
          >
            <input
              type="radio"
              name={groupId + "-category"}
              value={code}
              checked={category === code}
              onChange={() => setCategory(code)}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </fieldset>
      <FormField
        type="search"
        label={t("picker.search")}
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
        disabled={disabled}
      />
      <fieldset disabled={disabled}>
        <legend className="mb-1.5 text-sm font-medium text-slate-900">
          {t("itemType")}
        </legend>
        {choices.length ? (
          <ul className="max-h-64 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 bg-white">
            {choices.map((itemType) => (
              <li key={itemType.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50 has-checked:bg-blue-50 has-disabled:cursor-default">
                  <input
                    type="radio"
                    name={groupId + "-item-type"}
                    value={itemType.id}
                    checked={itemType.id === value}
                    disabled={!itemType.active}
                    onChange={() => onChange(itemType.id)}
                    className="size-4 shrink-0 accent-blue-700"
                  />
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    {catalogName(itemType, language)}
                  </span>
                  {!itemType.active ? (
                    <StatusBadge>{t("inactive")}</StatusBadge>
                  ) : itemType.clientId !== null ? (
                    <StatusBadge tone="info">{t("picker.custom")}</StatusBadge>
                  ) : null}
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status" className="text-sm text-slate-600">
            {t("picker.empty")}
          </p>
        )}
      </fieldset>
      {canCreate && !globalOnly && !disabled && categories.data.length > 0 && (
        <CustomTypeAction
          categories={categories.data}
          category={category || undefined}
          onCreated={(itemType) => {
            setSearch("");
            setCategory(itemType.category);
            onChange(itemType.id);
          }}
        />
      )}
    </div>
  );
};
