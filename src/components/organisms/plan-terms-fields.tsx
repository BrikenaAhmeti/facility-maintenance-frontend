import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { useCatalog } from "@/features/catalog/api/use-catalog";
import { catalogName } from "@/features/catalog/catalog-model";
import {
  coverageLevels,
  draftRow,
  type PlanDraftFields,
} from "@/features/plans/plan-forms";
import {
  catalogLabel,
  weekdayLabel,
  weekdays,
  type Segment,
} from "@/features/plans/plan-model";

type Row<Value> = { key: string; value: Value };

const TermRows = <Value,>({
  title,
  addLabel,
  rows,
  emptyRow,
  onChange,
  fields,
}: {
  title: string;
  addLabel: string;
  rows: Row<Value>[];
  emptyRow: Value;
  onChange: (rows: Row<Value>[]) => void;
  fields: (value: Value, update: (change: Partial<Value>) => void) => ReactNode;
}) => {
  const { t } = useTranslation("plans");
  return (
    <fieldset className="grid min-w-0 gap-3 rounded-lg border border-brand-border p-4">
      <legend className="px-1 font-semibold">{title}</legend>
      {rows.map(({ key, value }, index) => (
        <div
          key={key}
          className="grid gap-3 rounded-lg border border-brand-border p-3"
        >
          {fields(value, (changes) =>
            onChange(
              rows.map((row) =>
                row.key === key
                  ? { key, value: { ...row.value, ...changes } }
                  : row,
              ),
            ),
          )}
          <Button
            variant="secondary"
            size="sm"
            className="justify-self-start"
            aria-label={t("removeRow", { section: title, count: index + 1 })}
            onClick={() => onChange(rows.filter((row) => row.key !== key))}
          >
            {t("remove")}
          </Button>
        </div>
      ))}
      <Button
        variant="secondary"
        size="sm"
        className="justify-self-start"
        onClick={() => onChange([...rows, draftRow(emptyRow)])}
      >
        {addLabel}
      </Button>
    </fieldset>
  );
};

type Terms = Pick<
  PlanDraftFields,
  "categoryCoverage" | "itemCoverage" | "serviceHours" | "addOns"
>;

export const PlanTermsFields = ({
  draft,
  segments,
  onChange,
}: {
  draft: Terms;
  segments: Segment[];
  onChange: (terms: Partial<Terms>) => void;
}) => {
  const { t, i18n } = useTranslation("plans");
  const language = i18n.resolvedLanguage;
  const categoriesId = useId();
  const itemsId = useId();
  const { categories, itemTypes } = useCatalog();

  const coverageField = (
    value: (typeof coverageLevels)[number],
    onChange: (level: typeof value) => void,
  ) => (
    <SelectField
      label={t("fields.coverage")}
      value={value}
      onChange={(event) => {
        const level = coverageLevels.find(
          (option) => option === event.currentTarget.value,
        );
        if (level) onChange(level);
      }}
    >
      {coverageLevels.map((level) => (
        <option key={level} value={level}>
          {t(`coverage.${level}`)}
        </option>
      ))}
    </SelectField>
  );

  return (
    <div className="grid gap-4">
      <datalist id={categoriesId}>
        {categories.data?.map((category) => (
          <option
            key={category.code}
            value={category.code}
            label={catalogName(category, language)}
          />
        ))}
      </datalist>
      <datalist id={itemsId}>
        {itemTypes.data
          ?.filter(({ clientId }) => clientId === null)
          .map((item) => (
            <option
              key={item.id}
              value={item.id}
              label={catalogName(item, language)}
            />
          ))}
      </datalist>
      <TermRows
        title={t("fields.categoryCoverage")}
        addLabel={t("add.category")}
        rows={draft.categoryCoverage}
        emptyRow={{ categoryCode: "", level: "full" as const }}
        onChange={(categoryCoverage) => onChange({ categoryCoverage })}
        fields={(row, update) => (
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label={t("fields.categoryCode")}
              value={row.categoryCode}
              list={categoriesId}
              onChange={(event) =>
                update({ categoryCode: event.currentTarget.value })
              }
              required
            />
            {coverageField(row.level, (level) => update({ level }))}
          </div>
        )}
      />
      <TermRows
        title={t("fields.itemCoverage")}
        addLabel={t("add.item")}
        rows={draft.itemCoverage}
        emptyRow={{ itemTypeId: "", level: "full" as const }}
        onChange={(itemCoverage) => onChange({ itemCoverage })}
        fields={(row, update) => (
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label={t("fields.itemTypeId")}
              value={row.itemTypeId}
              list={itemsId}
              onChange={(event) =>
                update({ itemTypeId: event.currentTarget.value })
              }
              required
            />
            {coverageField(row.level, (level) => update({ level }))}
          </div>
        )}
      />
      <TermRows
        title={t("fields.serviceHours")}
        addLabel={t("add.hours")}
        rows={draft.serviceHours}
        emptyRow={{
          isoWeekday: 1,
          opensAt: "",
          closesAt: "",
          timeZone: "Europe/Tirane",
        }}
        onChange={(serviceHours) => onChange({ serviceHours })}
        fields={(row, update) => (
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label={t("fields.weekday")}
              value={row.isoWeekday}
              onChange={(event) =>
                update({ isoWeekday: Number(event.currentTarget.value) })
              }
            >
              {weekdays.map((day) => (
                <option key={day} value={day}>
                  {weekdayLabel(day, language)}
                </option>
              ))}
            </SelectField>
            <FormField
              label={t("fields.timeZone")}
              value={row.timeZone}
              onChange={(event) =>
                update({ timeZone: event.currentTarget.value })
              }
              required
            />
            <FormField
              label={t("fields.opensAt")}
              value={row.opensAt}
              onChange={(event) =>
                update({ opensAt: event.currentTarget.value })
              }
              required
            />
            <FormField
              label={t("fields.closesAt")}
              value={row.closesAt}
              onChange={(event) =>
                update({ closesAt: event.currentTarget.value })
              }
              required
            />
          </div>
        )}
      />
      <TermRows
        title={t("fields.addOns")}
        addLabel={t("add.addOn")}
        rows={draft.addOns}
        emptyRow={{
          code: "",
          nameEn: "",
          nameSq: "",
          price: "",
          requiredCategoryCode: "",
          segmentCodes: [],
          extendsHours24x7: false,
        }}
        onChange={(addOns) => onChange({ addOns })}
        fields={(row, update) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                label={t("fields.code")}
                value={row.code}
                onChange={(event) =>
                  update({ code: event.currentTarget.value })
                }
                required
              />
              <FormField
                label={t("fields.addOnPrice")}
                value={row.price}
                inputMode="decimal"
                onChange={(event) =>
                  update({ price: event.currentTarget.value })
                }
              />
              <FormField
                label={t("fields.nameEn")}
                value={row.nameEn}
                lang="en"
                onChange={(event) =>
                  update({ nameEn: event.currentTarget.value })
                }
                required
              />
              <FormField
                label={t("fields.nameSq")}
                value={row.nameSq}
                lang="sq"
                onChange={(event) =>
                  update({ nameSq: event.currentTarget.value })
                }
                required
              />
              <FormField
                label={t("fields.requiredCategory")}
                value={row.requiredCategoryCode}
                list={categoriesId}
                onChange={(event) =>
                  update({ requiredCategoryCode: event.currentTarget.value })
                }
              />
              <SelectField
                label={t("fields.addOnSegments")}
                value={row.segmentCodes}
                multiple
                onChange={(event) =>
                  update({
                    segmentCodes: Array.from(
                      event.currentTarget.selectedOptions,
                      ({ value }) => value,
                    ),
                  })
                }
              >
                {segments.map((segment) => (
                  <option key={segment.code} value={segment.code}>
                    {catalogLabel(segment, language)}
                  </option>
                ))}
              </SelectField>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-brand-deep"
                checked={row.extendsHours24x7}
                onChange={(event) =>
                  update({ extendsHours24x7: event.currentTarget.checked })
                }
              />
              {t("fields.extendsHours")}
            </label>
          </>
        )}
      />
    </div>
  );
};
