import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FormDialog } from "@/components/molecules/form-dialog";
import { moveNodeForm, rootDestination } from "@/features/layout/layout-forms";
import type { LayoutNode } from "@/features/layout/layout-model";
import { useFormValidation } from "@/lib/use-form-validation";

type MoveLayoutNodeDialogProps = {
  nodes: LayoutNode[];
  node: LayoutNode;
  pending: boolean;
  error?: string;
  onClose: () => void;
  onSave: (parentId: string | null) => void;
};

export const MoveLayoutNodeDialog = ({
  nodes,
  node,
  pending,
  error,
  onClose,
  onSave,
}: MoveLayoutNodeDialogProps) => {
  const { t } = useTranslation("layout");
  const current = node.parentId ?? rootDestination;
  const { field, validate } = useFormValidation(moveNodeForm(t, nodes, node), {
    destination: current,
  });
  const destination = field("destination");

  const radio = (value: string, label: string, disabled: boolean) => (
    <label className="flex items-baseline gap-2 rounded-md px-2 py-1.5 text-sm wrap-anywhere focus-within:bg-blue-50 has-disabled:text-slate-500">
      <input
        type="radio"
        name={destination.name}
        value={value}
        checked={destination.value === value}
        onChange={destination.onChange}
        disabled={disabled}
        className="shrink-0 accent-blue-700"
      />
      {label}
    </label>
  );

  const renderChoices = (
    branches: LayoutNode[],
    blocked = false,
  ): ReactNode => (
    <ul role="list" className="ms-2 border-s border-slate-200 ps-2">
      {branches.map((branch) => {
        const disabled = blocked || branch.id === node.id;
        return (
          <li key={branch.id}>
            {radio(branch.id, branch.name, disabled)}
            {branch.children.length > 0 &&
              renderChoices(branch.children, disabled)}
          </li>
        );
      })}
    </ul>
  );

  return (
    <FormDialog
      title={t("moveNode", { name: node.name })}
      submitLabel={t("move")}
      pending={pending}
      disabled={destination.value === current}
      onClose={onClose}
      onSubmit={() => {
        const result = validate();
        if (result.success) onSave(result.data.destination);
      }}
    >
      <fieldset disabled={pending} className="space-y-2">
        <legend className="text-sm font-medium">{t("destination")}</legend>
        <div className="max-h-64 overflow-auto rounded-lg border border-slate-200 p-2">
          {radio(rootDestination, t("topLevel"), !node.address)}
          {renderChoices(nodes)}
        </div>
        {!node.address && (
          <p className="text-sm text-slate-600">{t("moveRequiresAddress")}</p>
        )}
        {(error || destination.error) && (
          <p role="alert" className="text-sm text-red-700">
            {error ?? destination.error}
          </p>
        )}
      </fieldset>
    </FormDialog>
  );
};
