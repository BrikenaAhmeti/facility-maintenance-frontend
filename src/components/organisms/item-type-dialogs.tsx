import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { ConfirmDialog } from "@/components/molecules/confirm-dialog";
import { FormDialog } from "@/components/molecules/form-dialog";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { useItemTypeAction } from "@/features/catalog/api/use-catalog";
import { itemTypeFormSchema } from "@/features/catalog/catalog-forms";
import {
  catalogName,
  type CatalogCategory,
  type ItemType,
} from "@/features/catalog/catalog-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

export const ItemTypeFormDialog = ({
  categories,
  category,
  itemType,
  custom = false,
  onClose,
  onSaved,
}: {
  categories: readonly CatalogCategory[];
  category?: string;
  itemType?: ItemType;
  custom?: boolean;
  onClose: () => void;
  onSaved?: (itemType: ItemType) => void;
}) => {
  const { t, i18n } = useTranslation("catalog");
  const showToast = useToast();
  const save = useItemTypeAction();
  const { field, validate } = useFormValidation(
    itemTypeFormSchema(t, categories, itemType),
    {
      category: itemType?.category ?? category ?? categories[0]?.code ?? "",
      nameEn: itemType?.name.en ?? "",
      nameSq: itemType?.name.sq ?? "",
    },
  );
  const code = save.error instanceof ApiError ? save.error.code : undefined;

  return (
    <FormDialog
      title={t(itemType ? "renameTitle" : custom ? "createCustom" : "create")}
      submitLabel={t(itemType ? "save" : custom ? "createCustom" : "create")}
      pending={save.isPending}
      onClose={onClose}
      onSubmit={() => {
        const result = validate();
        if (!result.success) return;
        const action = itemType
          ? ({
              type: "rename",
              id: itemType.id,
              body: { name: result.data.name },
            } as const)
          : ({ type: "create", body: result.data } as const);
        save.mutate(action, {
          onSuccess: (saved) => {
            onClose();
            onSaved?.(saved);
            showToast({
              message: t(itemType ? "renamed" : "created"),
              tone: "success",
            });
          },
        });
      }}
    >
      <fieldset className="grid gap-4" disabled={save.isPending}>
        {!itemType && (
          <SelectField {...field("category")} label={t("category")} required>
            <option value="" disabled>
              {t("chooseCategory")}
            </option>
            {categories.map((category) => (
              <option key={category.code} value={category.code}>
                {catalogName(category, i18n.resolvedLanguage)}
              </option>
            ))}
          </SelectField>
        )}
        <FormField
          {...field("nameEn")}
          label={t("nameEnglish")}
          lang="en"
          required
        />
        <FormField
          {...field("nameSq")}
          label={t("nameAlbanian")}
          lang="sq"
          required
        />
        {save.error && (
          <p role="alert" className="text-sm text-red-700">
            {t(
              code === "CATALOG_ITEM_TYPE_EXISTS"
                ? "errors.duplicate"
                : code === "CATALOG_CUSTOM_NOT_ALLOWED"
                  ? "errors.customNotAllowed"
                  : "errors.save",
            )}
          </p>
        )}
      </fieldset>
    </FormDialog>
  );
};

export const DeactivateItemTypeDialog = ({
  itemType,
  onClose,
}: {
  itemType: ItemType;
  onClose: () => void;
}) => {
  const { t, i18n } = useTranslation("catalog");
  const showToast = useToast();
  const action = useItemTypeAction();

  return (
    <ConfirmDialog
      open
      title={t("deactivateTitle")}
      description={t("deactivateDescription", {
        name: catalogName(itemType, i18n.resolvedLanguage),
      })}
      confirmLabel={t("deactivate")}
      destructive
      pending={action.isPending}
      error={action.error ? t("errors.deactivate") : undefined}
      onCancel={onClose}
      onConfirm={() => {
        if (action.isPending) return;
        action.mutate(
          { type: "deactivate", id: itemType.id },
          {
            onSuccess: () => {
              onClose();
              showToast({ message: t("deactivated"), tone: "success" });
            },
          },
        );
      }}
    />
  );
};
