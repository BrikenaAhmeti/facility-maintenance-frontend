import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { FormDialog } from "@/components/molecules/form-dialog";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { childNodeForm, nodeNameForm } from "@/features/layout/layout-forms";
import { nodeTypes, type LayoutNode } from "@/features/layout/layout-model";
import { useFormValidation } from "@/lib/use-form-validation";

type NodeFormProps = {
  node: LayoutNode;
  pending: boolean;
  error?: string;
  onClose: () => void;
};

export const AddLayoutChildDialog = ({
  node,
  pending,
  error,
  onClose,
  onSave,
}: NodeFormProps & {
  onSave: (child: Pick<LayoutNode, "name" | "type">) => void;
}) => {
  const { t } = useTranslation("layout");
  const { field, validate, reset } = useFormValidation(childNodeForm(t), {
    type: "",
    name: "",
  });

  return (
    <FormDialog
      title={t("addChildTo", { name: node.name })}
      submitLabel={t("addChild")}
      pending={pending}
      onClose={onClose}
      onSubmit={() => {
        const result = validate();
        if (result.success) onSave(result.data);
      }}
    >
      <fieldset className="grid gap-4" disabled={pending}>
        <div className="space-y-2">
          <p className="text-sm font-medium">{t("templates.title")}</p>
          <div className="flex flex-wrap gap-2">
            {(["area", "floor"] as const).map((type) => (
              <Button
                key={type}
                variant="secondary"
                size="sm"
                onClick={() => {
                  const name = field("name").value;
                  const currentTemplate =
                    name === t("templates.area") ||
                    name === t("templates.floor");
                  reset({
                    type,
                    name:
                      !name || currentTemplate ? t(`templates.${type}`) : name,
                  });
                }}
              >
                {t(`templates.${type}`)}
              </Button>
            ))}
          </div>
        </div>
        <SelectField {...field("type")} label={t("type")} required>
          <option value="" disabled>
            {t("chooseType")}
          </option>
          {nodeTypes.map((type) => (
            <option key={type} value={type}>
              {t(`types.${type}`)}
            </option>
          ))}
        </SelectField>
        <FormField {...field("name")} label={t("name")} required />
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </fieldset>
    </FormDialog>
  );
};

export const RenameLayoutNodeForm = ({
  node,
  pending,
  error,
  onClose,
  onSave,
}: NodeFormProps & { onSave: (name: string) => void }) => {
  const { t } = useTranslation("layout");
  const { t: common } = useTranslation("common");
  const { field, validate } = useFormValidation(nodeNameForm(t), {
    name: node.name,
  });

  return (
    <form
      className="grid w-full max-w-md gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const result = validate();
        if (result.success) onSave(result.data.name);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !pending) onClose();
      }}
    >
      <FormField
        {...field("name")}
        label={t("name")}
        autoFocus
        onFocus={(event) => event.currentTarget.select()}
        required
        disabled={pending}
      />
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={pending}>
          {t("saveName")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={pending}
          onClick={onClose}
        >
          {common("dialog.cancel")}
        </Button>
      </div>
    </form>
  );
};
