import { useTranslation } from "react-i18next";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { euro, type Plan } from "@/features/plans/plan-model";
import {
  allowedExtras,
  selectedExtras,
  type RegistrationQuote,
  type RegistrationSiteValues,
} from "@/features/registration/registration-quote";

export const RegistrationAddOns = ({
  plan,
  segmentCode,
  sites,
  onChange,
}: {
  plan: Plan;
  segmentCode: string;
  sites: RegistrationSiteValues[];
  onChange: (sites: RegistrationSiteValues[]) => void;
}) => {
  const { t } = useTranslation("registration");
  if (plan.maintenanceMode === "self") return null;

  return (
    <section className="grid gap-3">
      <h2 className="text-xl font-semibold">{t("quote.addOns")}</h2>
      {sites.map((site, index) => {
        const allowed = allowedExtras(plan, site.scope, segmentCode);
        const extras = selectedExtras(allowed, site);
        const update = (changes: Partial<RegistrationSiteValues>) =>
          onChange(
            sites.map((current) =>
              current.id === site.id ? { ...current, ...changes } : current,
            ),
          );

        return (
          <fieldset
            key={site.id}
            className="grid gap-3 rounded-lg border border-brand-border p-4"
          >
            <legend className="px-1 text-sm font-semibold">
              {t("quote.addOnsAt", {
                site:
                  site.name.trim() ||
                  t("sites.addressNumber", { count: index + 1 }),
              })}
            </legend>
            {(["heating", "elevatorCoordination"] as const)
              .filter((key) => allowed[key])
              .map((key) => (
                <label key={key} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-brand-deep"
                    checked={site[key]}
                    onChange={(event) =>
                      update({ [key]: event.currentTarget.checked })
                    }
                  />
                  {t(`quote.options.${key}`)}
                </label>
              ))}
            <SelectField
              label={t("quote.response")}
              value={
                site.urgency === "roundTheClock" && !allowed.roundTheClock
                  ? ""
                  : site.urgency
              }
              onChange={(event) => {
                const value = event.currentTarget.value;
                update({
                  urgency:
                    value === "urgent" || value === "roundTheClock"
                      ? value
                      : "",
                });
              }}
            >
              <option value="">{t("quote.standard")}</option>
              <option value="urgent">{t("quote.options.urgent")}</option>
              {allowed.roundTheClock && (
                <option value="roundTheClock">
                  {t("quote.options.roundTheClock")}
                </option>
              )}
            </SelectField>
            {allowed.extraAcUnits && (
              <FormField
                label={t("quote.options.extraAcUnits")}
                value={site.extraAcUnits}
                inputMode="numeric"
                error={extras === null ? t("quote.extraAcInvalid") : undefined}
                onChange={(event) =>
                  update({ extraAcUnits: event.currentTarget.value })
                }
              />
            )}
          </fieldset>
        );
      })}
    </section>
  );
};

export const RegistrationQuoteSummary = ({
  quote,
  annual,
  onPeriodChange,
}: {
  quote: RegistrationQuote;
  annual: boolean;
  onPeriodChange: (annual: boolean) => void;
}) => {
  const { t, i18n } = useTranslation("registration");
  const { t: billing } = useTranslation("billing");
  const price = (cents: number) => euro(cents, i18n.resolvedLanguage);
  const { snapshot } = quote;
  const line = (label: string, cents: number, key = label) => (
    <div key={key} className="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd className="shrink-0 tabular-nums">{price(cents)}</dd>
    </div>
  );

  return (
    <section className="grid gap-4 rounded-xl border border-brand-border bg-brand-ground/35 p-4">
      <h2 className="text-xl font-semibold">{t("quote.title")}</h2>
      <p className="text-sm wrap-anywhere">
        <span className="font-semibold">{billing("quoteId")}</span> {quote.id}
      </p>
      <h3 className="text-base font-semibold">{t("quote.breakdown")}</h3>
      <dl className="grid gap-2 text-sm">
        {line(
          t("quote.basePrice", { plan: snapshot.planName }),
          snapshot.basePriceCents,
        )}
      </dl>
      {snapshot.sites.map((site) => (
        <section
          key={JSON.stringify([site.city, site.address])}
          className="grid gap-2 border-t border-brand-border pt-3"
        >
          <h4 className="break-words text-base font-semibold">
            {t("quote.addressLine", { address: site.address, city: site.city })}
          </h4>
          <dl className="grid gap-1 text-sm">
            {line(t("quote.sitePrice"), site.planPriceCents)}
            {line(
              t("quote.scopePrice", { scope: t(`sites.scopes.${site.scope}`) }),
              site.siteSurchargeCents,
            )}
            {site.extras.map(({ code, quantity, unitPriceCents }) =>
              line(
                t("quote.extraLine", {
                  extra: t(`quote.lines.${code}`),
                  count: quantity,
                }),
                quantity * unitPriceCents,
                code,
              ),
            )}
            {line(t("quote.siteTotal"), site.monthlyTotalCents)}
          </dl>
        </section>
      ))}
      <div className="grid gap-3 border-t border-brand-border pt-3">
        <SelectField
          label={t("quote.billingPeriod")}
          value={annual ? "annual" : "monthly"}
          onChange={(event) =>
            onPeriodChange(event.currentTarget.value === "annual")
          }
        >
          <option value="monthly">{t("quote.monthly")}</option>
          <option value="annual">{t("quote.annual")}</option>
        </SelectField>
        <p
          className="flex flex-wrap justify-between gap-2 font-semibold"
          aria-live="polite"
        >
          <span>{t(annual ? "quote.annualTotal" : "quote.monthlyTotal")}</span>
          <span className="tabular-nums">
            {price(annual ? quote.annualTotalCents : quote.monthlyTotalCents)}
          </span>
        </p>
      </div>
    </section>
  );
};
