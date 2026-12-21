import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { LoadError } from "@/components/molecules/load-error";
import { SelectField } from "@/components/molecules/select-field";
import { RegistrationAddresses } from "@/components/organisms/registration-addresses";
import { RegistrationAddOns } from "@/components/organisms/registration-quote";
import {
  locationDrafts,
  type SubscriptionChange,
  type SubscriptionChangeInput,
  type SubscriptionSelection,
} from "@/features/billing/subscription-change-model";
import {
  useCities,
  usePublishedPlans,
  useSegments,
} from "@/features/plans/api/use-plans";
import { catalogLabel, type PlanMode } from "@/features/plans/plan-model";
import { maintenanceModes } from "@/features/registration/registration-model";
import {
  allowedExtras,
  eligibleSegments,
  newRegistrationSite,
  registrationSitesSchema,
  scopesByType,
  selectedExtras,
} from "@/features/registration/registration-quote";

export const SubscriptionChangeForm = ({
  selection,
  currentPlanId,
  draft,
  addLocation,
  pending,
  error,
  onQuote,
  onClose,
}: {
  selection: SubscriptionSelection;
  currentPlanId: string;
  draft?: SubscriptionChange;
  addLocation: boolean;
  pending: boolean;
  error?: string;
  onQuote: (input: SubscriptionChangeInput) => void;
  onClose: () => void;
}) => {
  const { t, i18n } = useTranslation("billing");
  const { t: registration } = useTranslation("registration");
  const { t: common } = useTranslation("common");
  const current = selection.pricing.snapshot;
  const initial = draft?.selection.pricing.snapshot ?? current;
  const firstScope = selection.sites[0].scope;
  const organizationType =
    firstScope === "business"
      ? "business"
      : firstScope === "home"
        ? "private"
        : "building";
  const scopes = scopesByType[organizationType];
  const [sites, setSites] = useState(() => [
    ...locationDrafts(draft?.selection ?? selection),
    ...(addLocation ? [newRegistrationSite(firstScope)] : []),
  ]);
  const [mode, setMode] = useState<PlanMode>(initial.maintenanceMode);
  const [pickedSegment, setPickedSegment] = useState(initial.segmentCode);
  const [pickedPlan, setPickedPlan] = useState(
    draft?.planVersionId ?? currentPlanId,
  );
  const [submitted, setSubmitted] = useState(false);
  const cities = useCities().data ?? [];
  const segmentQuery = useSegments();
  const segments = eligibleSegments(
    segmentQuery.data ?? [],
    organizationType,
    sites,
  );
  const hasUnits = sites.some((site) => site.scope === "building_with_units");
  const currentSegmentMatches =
    current.segmentCode !==
    (hasUnits ? "building_shared_only" : "building_with_units");
  const segmentCode =
    segments.find(({ code }) => code === pickedSegment)?.code ??
    (currentSegmentMatches ? current.segmentCode : (segments[0]?.code ?? ""));
  const plans = usePublishedPlans(mode, segmentCode);
  const currentEligible =
    current.maintenanceMode === mode && current.segmentCode === segmentCode;
  const options = plans.data ?? [];
  const planId =
    options.find(({ id }) => id === pickedPlan)?.id ??
    (currentEligible ? currentPlanId : "");
  const plan = options.find(({ id }) => id === planId);
  const requireDetails = mode === "managed";
  const addresses = registrationSitesSchema(
    registration,
    cities,
    requireDetails,
  ).safeParse(sites);
  const extras = sites.map((site) => {
    if (mode === "self") return {};
    return selectedExtras(
      plan
        ? allowedExtras(plan, site.scope, segmentCode)
        : {
            heating: true,
            elevatorCoordination:
              site.scope === "common_areas" ||
              site.scope === "building_with_units",
            extraAcUnits: true,
            urgent: true,
            roundTheClock: true,
          },
      site,
    );
  });

  return (
    <form
      noValidate
      className="space-y-4 border-t border-brand-border pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
        if (
          pending ||
          !addresses.success ||
          !segmentCode ||
          !planId ||
          extras.some((extra) => extra === null)
        )
          return;
        onQuote({
          planVersionId: planId,
          segmentCode,
          sites: addresses.data.map((site, index) => ({
            ...site,
            extras: extras[index] ?? undefined,
          })),
        });
      }}
    >
      <h3 className="font-semibold">{t("changes.editTitle")}</h3>
      <fieldset disabled={pending} className="space-y-4">
        <RegistrationAddresses
          sites={sites}
          scopes={scopes}
          cities={cities}
          requireDetails={requireDetails}
          issues={submitted ? (addresses.error?.issues ?? []) : []}
          onChange={setSites}
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectField
            label={registration("maintenanceMode")}
            value={mode}
            onChange={(event) => {
              const next = maintenanceModes.find(
                (item) => item === event.currentTarget.value,
              );
              if (next) {
                setMode(next);
                setPickedPlan(currentPlanId);
              }
            }}
          >
            {maintenanceModes.map((item) => (
              <option key={item} value={item}>
                {registration(`maintenanceModes.${item}.label`)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={registration("sites.segment")}
            value={segmentCode}
            onChange={(event) => setPickedSegment(event.currentTarget.value)}
          >
            {!segments.some(({ code }) => code === segmentCode) && (
              <option value={segmentCode}>
                {t(
                  segmentCode
                    ? "changes.currentSegment"
                    : "changes.chooseSegment",
                )}
              </option>
            )}
            {segments.map((segment) => (
              <option key={segment.code} value={segment.code}>
                {catalogLabel(segment, i18n.resolvedLanguage)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={t("changes.plan")}
            value={planId}
            onChange={(event) => setPickedPlan(event.currentTarget.value)}
            error={submitted && !planId ? t("changes.choosePlan") : undefined}
          >
            <option value="">{t("changes.choosePlan")}</option>
            {currentEligible &&
              !options.some(({ id }) => id === currentPlanId) && (
                <option value={currentPlanId}>{current.planName}</option>
              )}
            {options.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
        </div>
        {(segmentQuery.isError || plans.isError) && (
          <LoadError
            message={t("changes.errors.catalog")}
            onRetry={() => {
              if (segmentQuery.isError) void segmentQuery.refetch();
              if (plans.isError) void plans.refetch();
            }}
          />
        )}
        {plan && (
          <RegistrationAddOns
            plan={plan}
            segmentCode={segmentCode}
            sites={sites}
            onChange={setSites}
          />
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" loading={pending}>
            {t("changes.review")}
          </Button>
          <Button size="sm" variant="secondary" onClick={onClose}>
            {common("dialog.cancel")}
          </Button>
        </div>
      </fieldset>
    </form>
  );
};
