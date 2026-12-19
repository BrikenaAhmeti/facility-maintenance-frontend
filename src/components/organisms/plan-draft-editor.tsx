import { useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { PlanTermsFields } from "@/components/organisms/plan-terms-fields";
import { usePlanChange } from "@/features/plans/api/use-plans";
import {
  initialPlanDraft,
  planDraftForm,
  type PlanDraftFields,
} from "@/features/plans/plan-forms";
import {
  catalogLabel,
  limitKeys,
  type Plan,
  type Segment,
} from "@/features/plans/plan-model";
import { maintenanceModes } from "@/features/registration/registration-model";
import { ApiError } from "@/lib/api-client";

export const PlanDraftEditor = ({
  plan,
  newVersion,
  segments,
  onClose,
}: {
  plan?: Plan;
  newVersion?: boolean;
  segments: Segment[];
  onClose: () => void;
}) => {
  const { t, i18n } = useTranslation("plans");
  const { t: common } = useTranslation("common");
  const showToast = useToast();
  const save = usePlanChange();
  const [draft, setDraft] = useState(() => initialPlanDraft(plan));
  const [attempted, setAttempted] = useState(false);
  const validation = planDraftForm(t).safeParse({
    ...draft,
    categoryCoverage: draft.categoryCoverage.map(({ value }) => value),
    itemCoverage: draft.itemCoverage.map(({ value }) => value),
    serviceHours: draft.serviceHours.map(({ value }) => value),
    addOns: draft.addOns.map(({ value }) => value),
  });
  const issues = attempted ? (validation.error?.issues ?? []) : [];
  const update = (changes: Partial<PlanDraftFields>) =>
    setDraft((previous) => ({ ...previous, ...changes }));
  const input = (
    field:
      | "code"
      | "name"
      | "billingIntervalMonths"
      | "basePrice"
      | "includedSites"
      | "extraSitePrice",
  ) => ({
    label: t(`fields.${field}`),
    value: draft[field],
    error: issues.find(({ path }) => path[0] === field)?.message,
    onChange: (event: ChangeEvent<HTMLInputElement>) =>
      update({ [field]: event.currentTarget.value }),
    required: true,
  });

  return (
    <section className="grid max-w-4xl gap-5 rounded-xl border border-brand-border bg-brand-surface p-4 sm:p-6">
      <h2 className="text-2xl font-semibold">
        {t(newVersion ? "newVersion" : plan ? "editDraft" : "newPlan")}
      </h2>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setAttempted(true);
          if (!validation.success || save.isPending) return;
          save.mutate(
            {
              type: "save",
              id: newVersion ? undefined : plan?.id,
              draft: validation.data,
            },
            {
              onSuccess: () => {
                onClose();
                showToast({ message: t("savedDraft"), tone: "success" });
              },
            },
          );
        }}
      >
        <fieldset className="grid gap-5" disabled={save.isPending}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              {...input("code")}
              readOnly={Boolean(plan)}
              maxLength={64}
            />
            <FormField {...input("name")} maxLength={120} />
            <SelectField
              label={t("fields.maintenanceMode")}
              value={draft.maintenanceMode}
              onChange={(event) => {
                const mode = maintenanceModes.find(
                  (mode) => mode === event.currentTarget.value,
                );
                if (mode) update({ maintenanceMode: mode });
              }}
            >
              {maintenanceModes.map((mode) => (
                <option key={mode} value={mode}>
                  {t(`modes.${mode}`)}
                </option>
              ))}
            </SelectField>
            <FormField
              {...input("billingIntervalMonths")}
              inputMode="numeric"
            />
            <FormField {...input("basePrice")} inputMode="decimal" />
            <FormField {...input("includedSites")} inputMode="numeric" />
            <FormField {...input("extraSitePrice")} inputMode="decimal" />
          </div>
          <fieldset className="grid gap-2 rounded-lg border border-brand-border p-4 sm:grid-cols-2">
            <legend className="px-1 font-semibold">{t("segments")}</legend>
            {segments.map((segment) => (
              <label
                key={segment.code}
                className="flex items-start gap-2 text-sm"
              >
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-brand-deep"
                  checked={draft.segmentCodes.includes(segment.code)}
                  onChange={(event) =>
                    update({
                      segmentCodes: event.currentTarget.checked
                        ? [...draft.segmentCodes, segment.code]
                        : draft.segmentCodes.filter(
                            (code) => code !== segment.code,
                          ),
                    })
                  }
                />
                {catalogLabel(segment, i18n.resolvedLanguage)}
              </label>
            ))}
          </fieldset>
          <fieldset className="grid gap-3 rounded-lg border border-brand-border p-4 sm:grid-cols-2">
            <legend className="px-1 font-semibold">{t("limits.title")}</legend>
            {limitKeys.map((key) => (
              <FormField
                key={key}
                label={t(`limits.${key}`)}
                value={draft.limits[key]}
                inputMode="numeric"
                error={
                  issues.find(
                    ({ path }) => path[0] === "limits" && path[1] === key,
                  )?.message
                }
                onChange={(event) =>
                  update({
                    limits: {
                      ...draft.limits,
                      [key]: event.currentTarget.value,
                    },
                  })
                }
              />
            ))}
          </fieldset>
          <PlanTermsFields
            draft={draft}
            segments={segments}
            onChange={update}
          />
          {issues.length > 0 && (
            <ul
              role="alert"
              className="list-disc space-y-1 pl-5 text-sm text-red-700"
            >
              {[...new Set(issues.map(({ message }) => message))].map(
                (message) => (
                  <li key={message}>{message}</li>
                ),
              )}
            </ul>
          )}
          {save.error && (
            <p role="alert" className="text-sm text-red-700">
              {t(
                save.error instanceof ApiError && save.error.statusCode === 409
                  ? "errors.changed"
                  : "errors.save",
              )}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={save.isPending}>
              {t("saveDraft")}
            </Button>
            <Button variant="secondary" onClick={onClose}>
              {common("dialog.cancel")}
            </Button>
          </div>
        </fieldset>
      </form>
    </section>
  );
};
