import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Dialog } from "@/components/molecules/dialog";
import { coverageLevel } from "@/features/plans/plan-forms";
import {
  catalogLabel,
  euro,
  limitKeys,
  weekdayLabel,
  type Plan,
  type Segment,
} from "@/features/plans/plan-model";

const describe = (
  plan: Plan,
  segments: Segment[],
  t: TFunction<"plans">,
  language?: string,
) => {
  const price = (cents: number) => euro(cents, language);
  const segmentNames = (codes: string[]) =>
    codes.map((code) => {
      const segment = segments.find((item) => item.code === code);
      return segment
        ? t("namedCode", { name: catalogLabel(segment, language), code })
        : code;
    });

  return {
    name: [plan.name],
    maintenanceMode: [t(`modes.${plan.maintenanceMode}`)],
    billingIntervalMonths: [String(plan.billingIntervalMonths)],
    basePrice: [price(plan.basePriceCents)],
    includedSites: plan.sitePricing
      ? [String(plan.sitePricing.includedSites)]
      : [],
    extraSitePrice: plan.sitePricing
      ? [price(plan.sitePricing.extraSitePriceCents)]
      : [],
    segments: segmentNames(plan.segmentCodes),
    limits: limitKeys.flatMap((key) => {
      const value = plan.limits?.[key];
      return value == null
        ? []
        : [t("labeledValue", { label: t(`limits.${key}`), value })];
    }),
    categoryCoverage: plan.categoryCoverage.map((row) =>
      t("labeledValue", {
        label: row.categoryCode,
        value: t(`coverage.${coverageLevel(row)}`),
      }),
    ),
    itemCoverage: plan.itemCoverage.map((row) =>
      t("labeledValue", {
        label: row.itemTypeId,
        value: t(`coverage.${coverageLevel(row)}`),
      }),
    ),
    serviceHours: plan.serviceHours.map(
      ({ isoWeekday, opensAt, closesAt, timeZone }) =>
        t("hoursWindow", {
          day: weekdayLabel(isoWeekday, language),
          opensAt,
          closesAt,
          timeZone,
        }),
    ),
    addOns: plan.addOns.map(
      ({
        code,
        nameEn,
        nameSq,
        priceCents,
        requiredCategoryCode,
        segmentCodes,
        extendsHours24x7,
      }) =>
        [
          t("namedCode", { name: nameEn + " / " + nameSq, code }),
          priceCents == null ? null : price(priceCents),
          requiredCategoryCode
            ? t("labeledValue", {
                label: t("fields.requiredCategory"),
                value: requiredCategoryCode,
              })
            : null,
          ...segmentNames(segmentCodes),
          extendsHours24x7 ? t("fields.extendsHours") : null,
        ]
          .filter(Boolean)
          .join(" · "),
    ),
  };
};

export const PlanPublishDialog = ({
  draft,
  published,
  segments,
  pending,
  error,
  onClose,
  onPublish,
}: {
  draft: Plan;
  published?: Plan;
  segments: Segment[];
  pending: boolean;
  error?: string;
  onClose: () => void;
  onPublish: () => void;
}) => {
  const { t, i18n } = useTranslation("plans");
  const { t: common } = useTranslation("common");
  const next = describe(draft, segments, t, i18n.resolvedLanguage);
  const previous =
    published && describe(published, segments, t, i18n.resolvedLanguage);
  const fields = Object.keys(next) as (keyof typeof next)[];
  const changes = fields.filter(
    (field) =>
      JSON.stringify(previous?.[field] ?? []) !== JSON.stringify(next[field]),
  );
  const terms = (values: string[]) =>
    values.length ? (
      <ul className="grid gap-1">
        {values.map((value, index) => (
          <li key={index} className="break-words">
            {value}
          </li>
        ))}
      </ul>
    ) : (
      t("none")
    );
  return (
    <Dialog
      open
      title={t("reviewPublish")}
      description={t(published ? "reviewReplacement" : "reviewNew", {
        name: draft.name,
        version: draft.version,
        previous: published?.version,
      })}
      dismissible={!pending}
      onClose={onClose}
      actions={
        <>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            {common("dialog.cancel")}
          </Button>
          <Button loading={pending} onClick={onPublish}>
            {t("publish")}
          </Button>
        </>
      }
    >
      {changes.length === 0 ? (
        <p>{t("noChanges")}</p>
      ) : (
        <dl className="grid gap-3 text-sm">
          {changes.map((field) => (
            <div
              key={field}
              className="grid gap-2 border-t border-brand-border pt-3"
            >
              <dt className="font-semibold">
                {t(
                  field === "segments"
                    ? "segments"
                    : field === "limits"
                      ? "limits.title"
                      : `fields.${field}`,
                )}
              </dt>
              <dd
                className={published ? "grid gap-3 sm:grid-cols-2" : undefined}
              >
                {previous && (
                  <div>
                    <p className="font-medium text-slate-600">
                      {t("previous")}
                    </p>
                    {terms(previous[field])}
                  </div>
                )}
                <div>
                  <p className="font-medium text-slate-600">{t("proposed")}</p>
                  {terms(next[field])}
                </div>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}
    </Dialog>
  );
};
