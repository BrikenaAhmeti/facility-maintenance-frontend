import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { FormDialog } from "@/components/molecules/form-dialog";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { DataTable } from "@/components/organisms/data-table";
import { useSavePlanCatalogEntry } from "@/features/plans/api/use-plans";
import {
  catalogEntryForm,
  catalogSegmentForm,
} from "@/features/plans/plan-forms";
import type { City, Segment } from "@/features/plans/plan-model";
import { clientTypes } from "@/features/registration/registration-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

type Catalog = "cities" | "segments";

const PlanCatalogForm = ({
  catalog,
  entry,
  onClose,
}: {
  catalog: Catalog;
  entry?: City | Segment;
  onClose: () => void;
}) => {
  const { t } = useTranslation("plans");
  const showToast = useToast();
  const save = useSavePlanCatalogEntry();
  const { values, field, validate } = useFormValidation(catalogEntryForm(t), {
    code: entry?.code ?? "",
    nameEn: entry?.nameEn ?? "",
    nameSq: entry?.nameSq ?? "",
  });
  const [organizationType, setOrganizationType] = useState(
    entry && "organizationType" in entry ? entry.organizationType : "",
  );
  const [typeError, setTypeError] = useState(false);

  return (
    <FormDialog
      title={t(
        entry ? "editEntry" : catalog === "cities" ? "add.city" : "add.segment",
      )}
      submitLabel={t("saveEntry")}
      pending={save.isPending}
      onClose={onClose}
      onSubmit={() => {
        const result = validate();
        const segment = catalogSegmentForm(t).safeParse({
          ...values,
          organizationType,
        });
        setTypeError(catalog === "segments" && !organizationType);
        if (!result.success || (catalog === "segments" && !segment.success))
          return;

        const callbacks = {
          onSuccess: () => {
            onClose();
            showToast({ message: t("savedEntry"), tone: "success" });
          },
        };
        if (catalog === "cities")
          save.mutate(
            { catalog, body: result.data, editing: Boolean(entry) },
            callbacks,
          );
        else if (segment.success)
          save.mutate(
            { catalog, body: segment.data, editing: Boolean(entry) },
            callbacks,
          );
      }}
    >
      <fieldset disabled={save.isPending} className="grid gap-3">
        <FormField
          {...field("code")}
          label={t("fields.code")}
          readOnly={Boolean(entry)}
          required
        />
        <FormField
          {...field("nameEn")}
          label={t("fields.nameEn")}
          lang="en"
          required
        />
        <FormField
          {...field("nameSq")}
          label={t("fields.nameSq")}
          lang="sq"
          required
        />
        {catalog === "segments" && (
          <SelectField
            label={t("fields.clientType")}
            value={organizationType}
            error={typeError ? t("validation.clientType") : undefined}
            onChange={(event) => {
              const match = clientTypes.find(
                (type) => type === event.currentTarget.value,
              );
              if (match) {
                setOrganizationType(match);
                setTypeError(false);
              }
            }}
          >
            <option value="" disabled>
              {t("validation.clientType")}
            </option>
            {clientTypes.map((type) => (
              <option key={type} value={type}>
                {t(`clientTypes.${type}`)}
              </option>
            ))}
          </SelectField>
        )}
        {save.error && (
          <p role="alert" className="text-sm text-red-700">
            {t(
              save.error instanceof ApiError && save.error.statusCode === 409
                ? "errors.duplicateCode"
                : "errors.saveEntry",
            )}
          </p>
        )}
      </fieldset>
    </FormDialog>
  );
};

export const PlanCatalogEntries = ({
  catalog,
  entries,
}: {
  catalog: Catalog;
  entries: (City | Segment)[];
}) => {
  const { t } = useTranslation("plans");
  const [editor, setEditor] = useState<{ entry?: City | Segment } | null>(null);

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold">{t(catalog)}</h2>
        <Button onClick={() => setEditor({})}>
          {t(catalog === "cities" ? "add.city" : "add.segment")}
        </Button>
      </div>
      <DataTable<City | Segment>
        caption={t(catalog)}
        rows={entries}
        getRowKey={({ code }) => code}
        emptyMessage={t(catalog === "cities" ? "emptyCities" : "emptySegments")}
        columns={[
          { id: "code", header: t("fields.code"), cell: ({ code }) => code },
          {
            id: "en",
            header: t("fields.nameEn"),
            cell: ({ nameEn }) => <span lang="en">{nameEn}</span>,
          },
          {
            id: "sq",
            header: t("fields.nameSq"),
            cell: ({ nameSq }) => <span lang="sq">{nameSq}</span>,
          },
          ...(catalog === "segments"
            ? [
                {
                  id: "clientType",
                  header: t("fields.clientType"),
                  cell: (entry: City | Segment) =>
                    "organizationType" in entry
                      ? t(`clientTypes.${entry.organizationType}`)
                      : null,
                },
              ]
            : []),
          {
            id: "actions",
            header: t("actions"),
            cell: (entry) => (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setEditor({ entry })}
              >
                {t("editEntry")}
              </Button>
            ),
          },
        ]}
      />
      {editor && (
        <PlanCatalogForm
          catalog={catalog}
          entry={editor.entry}
          onClose={() => setEditor(null)}
        />
      )}
    </section>
  );
};
