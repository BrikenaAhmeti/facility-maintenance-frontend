import { useId, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import type { ZodIssue } from "zod";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { catalogLabel, type City } from "@/features/plans/plan-model";
import {
  newRegistrationSite,
  type RegistrationSiteValues,
} from "@/features/registration/registration-quote";

export const RegistrationAddresses = ({
  sites,
  scopes,
  cities,
  issues,
  requireDetails = true,
  onChange,
}: {
  sites: RegistrationSiteValues[];
  scopes: readonly RegistrationSiteValues["scope"][];
  cities: City[];
  issues: readonly ZodIssue[];
  requireDetails?: boolean;
  onChange: (sites: RegistrationSiteValues[]) => void;
}) => {
  const { t, i18n } = useTranslation("registration");
  const cityList = useId();

  return (
    <section className="grid gap-4">
      <h2 className="text-xl font-semibold">{t("sites.title")}</h2>
      {cities.length > 0 && (
        <datalist id={cityList}>
          {cities.map((city) => (
            <option
              key={city.code}
              value={catalogLabel(city, i18n.resolvedLanguage)}
            />
          ))}
        </datalist>
      )}
      {sites.map((site, index) => {
        const update = (changes: Partial<RegistrationSiteValues>) =>
          onChange(
            sites.map((current) =>
              current.id === site.id ? { ...current, ...changes } : current,
            ),
          );
        const field = (
          key: "name" | "city" | "address" | "coveredUnitCount" | "staffCount",
        ) => ({
          value: site[key],
          onChange: (event: ChangeEvent<HTMLInputElement>) =>
            update({ [key]: event.currentTarget.value }),
          error: issues.find(({ path }) => path[0] === index && path[1] === key)
            ?.message,
        });

        return (
          <fieldset
            key={site.id}
            className="grid gap-3 rounded-lg border border-brand-border p-4"
          >
            <legend className="px-1 text-sm font-semibold">
              {t("sites.addressNumber", { count: index + 1 })}
            </legend>
            <FormField
              {...field("name")}
              label={t("sites.name")}
              maxLength={120}
              required
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                {...field("city")}
                label={t("sites.city")}
                list={cities.length ? cityList : undefined}
                maxLength={120}
                required
              />
              {scopes.length > 1 && (
                <SelectField
                  label={t("sites.scope")}
                  value={site.scope}
                  onChange={(event) => {
                    const scope = scopes.find(
                      (option) => option === event.currentTarget.value,
                    );
                    if (scope) update({ scope });
                  }}
                >
                  {scopes.map((scope) => (
                    <option key={scope} value={scope}>
                      {t(`sites.scopes.${scope}`)}
                    </option>
                  ))}
                </SelectField>
              )}
            </div>
            <FormField
              {...field("address")}
              label={t("sites.street")}
              maxLength={254}
              required
            />
            {site.scope === "business" && (
              <FormField
                {...field("staffCount")}
                label={t("sites.staff")}
                inputMode="numeric"
                required={requireDetails}
              />
            )}
            {site.scope === "building_with_units" && (
              <FormField
                {...field("coveredUnitCount")}
                label={t("sites.coveredUnits")}
                inputMode="numeric"
                required={requireDetails}
              />
            )}
            {sites.length > 1 && (
              <Button
                size="sm"
                variant="secondary"
                className="justify-self-start"
                onClick={() =>
                  onChange(sites.filter(({ id }) => id !== site.id))
                }
              >
                {t("sites.removeAddress", { count: index + 1 })}
              </Button>
            )}
          </fieldset>
        );
      })}
      <Button
        variant="secondary"
        className="justify-self-start"
        onClick={() => onChange([...sites, newRegistrationSite(scopes[0])])}
      >
        {t("sites.addAddress")}
      </Button>
    </section>
  );
};
