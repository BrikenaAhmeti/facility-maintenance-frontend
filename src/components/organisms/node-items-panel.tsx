import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { ConfirmDialog } from "@/components/molecules/confirm-dialog";
import { FormDialog } from "@/components/molecules/form-dialog";
import { FormField } from "@/components/molecules/form-field";
import { LoadError } from "@/components/molecules/load-error";
import { ItemTypePicker } from "@/components/organisms/item-type-picker";
import { useCanCreateCustomType } from "@/features/catalog/api/use-catalog";
import {
  itemActionError,
  useItemAction,
  useNodeItems,
  type ItemAction,
} from "@/features/items/api/use-items";
import { addItemsForm, renameItemForm } from "@/features/items/item-forms";
import type { Item } from "@/features/items/item-model";
import type { LayoutNode } from "@/features/layout/layout-model";
import { useFormValidation } from "@/lib/use-form-validation";

type ItemFormProps = {
  pending: boolean;
  error?: string;
  onClose: () => void;
  onSave: (action: ItemAction) => void;
};

const AddItemsDialog = ({ pending, error, onClose, onSave }: ItemFormProps) => {
  const { t } = useTranslation("layout");
  const canUseCustomTypes = useCanCreateCustomType();
  const { values, field, setValue, validate } = useFormValidation(
    addItemsForm(t),
    {
      itemTypeId: "",
      quantity: "1",
    },
  );
  const itemTypeError = field("itemTypeId").error;

  return (
    <FormDialog
      title={t("items.add")}
      submitLabel={t("items.add")}
      pending={pending}
      onClose={onClose}
      onSubmit={() => {
        const result = validate();
        if (result.success) onSave({ type: "add", ...result.data });
      }}
    >
      <div className="space-y-4">
        <ItemTypePicker
          value={values.itemTypeId || null}
          onChange={(id) => setValue("itemTypeId", id)}
          disabled={pending}
          globalOnly={!canUseCustomTypes}
        />
        {itemTypeError && (
          <p role="alert" className="text-sm text-red-700">
            {itemTypeError}
          </p>
        )}
        <FormField
          {...field("quantity")}
          label={t("items.quantity")}
          type="number"
          min={1}
          max={50}
          step={1}
          disabled={pending}
          required
        />
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    </FormDialog>
  );
};

const RenameItemDialog = ({
  item,
  pending,
  error,
  onClose,
  onSave,
}: ItemFormProps & { item: Item }) => {
  const { t } = useTranslation("layout");
  const { field, validate } = useFormValidation(renameItemForm(t), {
    name: item.name,
  });

  return (
    <FormDialog
      title={t("items.renameItem", { name: item.name })}
      submitLabel={t("saveName")}
      pending={pending}
      onClose={onClose}
      onSubmit={() => {
        const result = validate();
        if (result.success)
          onSave({ type: "rename", id: item.id, name: result.data.name });
      }}
    >
      <FormField
        {...field("name")}
        label={t("name")}
        disabled={pending}
        required
      />
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </FormDialog>
  );
};

type ItemEditor = { type: "add" } | { type: "rename" | "remove"; item: Item };

export const NodeItemsPanel = ({
  clientId,
  node,
  readOnly = false,
}: {
  clientId: string;
  node: Pick<LayoutNode, "id" | "name">;
  readOnly?: boolean;
}) => {
  const { t } = useTranslation("layout");
  const titleId = useId();
  const items = useNodeItems(clientId, node.id);
  const mutation = useItemAction(clientId, node.id);
  const [editor, setEditor] = useState<ItemEditor | null>(null);
  const error = editor
    ? itemActionError(t, mutation.error, editor.type)
    : undefined;
  const closeEditor = () => setEditor(null);
  const openEditor = (action: ItemEditor) => {
    mutation.reset();
    setEditor(action);
  };
  const save = (action: ItemAction) => {
    if (!mutation.isPending)
      mutation.mutate(action, { onSuccess: closeEditor });
  };

  return (
    <section
      aria-labelledby={titleId}
      className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
    >
      <h2 id={titleId} className="text-lg font-semibold wrap-anywhere">
        {t("items.nodeTitle", { name: node.name })}
      </h2>
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button
            size="sm"
            disabled={mutation.isPending}
            onClick={() => openEditor({ type: "add" })}
          >
            {t("items.add")}
          </Button>
          {Boolean(items.data?.length) && (
            <Link
              to="/client/layout/$nodeId/qr"
              params={{ nodeId: node.id }}
              className="rounded-sm text-sm font-medium text-blue-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-blue-700"
            >
              {t("items.qrLabels")}
            </Link>
          )}
        </div>
      )}
      {items.isPending ? (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Spinner /> {t("items.loading")}
        </p>
      ) : items.isError ? (
        <LoadError
          message={t("items.errors.load")}
          onRetry={() => void items.refetch()}
        />
      ) : items.data.length ? (
        <ul role="list" className="divide-y divide-slate-200">
          {items.data.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <p className="min-w-0 text-sm font-medium wrap-anywhere">
                {item.name}
              </p>
              {!readOnly && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={mutation.isPending}
                    aria-label={t("items.renameItem", { name: item.name })}
                    onClick={() => openEditor({ type: "rename", item })}
                  >
                    {t("rename")}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={mutation.isPending}
                    aria-label={t("items.removeItem", { name: item.name })}
                    onClick={() => openEditor({ type: "remove", item })}
                  >
                    {t("items.remove")}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-600">{t("items.empty")}</p>
      )}
      {!readOnly && editor?.type === "add" && (
        <AddItemsDialog
          pending={mutation.isPending}
          error={error}
          onClose={closeEditor}
          onSave={save}
        />
      )}
      {!readOnly && editor?.type === "rename" && (
        <RenameItemDialog
          item={editor.item}
          pending={mutation.isPending}
          error={error}
          onClose={closeEditor}
          onSave={save}
        />
      )}
      {!readOnly && editor?.type === "remove" && (
        <ConfirmDialog
          open
          title={t("items.confirmRemove", { name: editor.item.name })}
          description={t("items.removeDescription")}
          confirmLabel={t("items.remove")}
          destructive
          pending={mutation.isPending}
          error={error}
          onCancel={closeEditor}
          onConfirm={() => save({ type: "remove", id: editor.item.id })}
        />
      )}
    </section>
  );
};
