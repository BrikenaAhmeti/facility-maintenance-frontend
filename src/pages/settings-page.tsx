import { useNavigate, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { BrandLogo } from "@/components/atoms/brand-logo";
import { Button } from "@/components/atoms/button";
import {
  brandPalettes,
  defaultBrandPalette,
  type BrandPalette,
} from "@/lib/brand";

export const SettingsPage = () => {
  const { t } = useTranslation("common");
  const { palette = defaultBrandPalette } = useSearch({
    from: "/dashboard-layout/settings",
  });
  const navigate = useNavigate({ from: "/settings" });

  const preview = (option: BrandPalette) =>
    void navigate({
      search: { palette: option === defaultBrandPalette ? undefined : option },
      replace: true,
    });

  return (
    <section className="max-w-5xl">
      <h1 className="text-4xl leading-tight">{t("settings.title")}</h1>
      <fieldset className="mt-6" aria-describedby="palette-preview-description">
        <legend className="font-semibold">{t("settings.preview")}</legend>
        <p
          id="palette-preview-description"
          className="mt-1 text-sm text-brand-accent-text"
        >
          {t("settings.previewDescription")}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {brandPalettes.map((option) => (
            <label
              key={option}
              className="grid min-w-0 cursor-pointer gap-3 rounded-xl border border-brand-border bg-brand-surface p-2.5 has-checked:border-brand-deep has-checked:ring-1 has-checked:ring-brand-deep has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-accent-text sm:p-3"
            >
              <span
                data-brand-palette={option}
                aria-hidden="true"
                className="grid min-h-18 place-items-center content-center gap-1 rounded-md bg-brand-ground p-1.5"
              >
                <BrandLogo
                  palette={option}
                  decorative
                  className="w-full max-w-44"
                />
                <span className="flex gap-1">
                  <span className="h-1 w-4 rounded-full bg-brand-deep" />
                  <span className="h-1 w-4 rounded-full bg-brand-accent" />
                </span>
              </span>
              <span className="flex items-start gap-2 text-sm leading-snug font-semibold">
                <input
                  type="radio"
                  name="brand-palette"
                  value={option}
                  checked={palette === option}
                  onChange={() => preview(option)}
                  className="mt-0.5 size-4 shrink-0 accent-brand-deep"
                />
                {t(`settings.palettes.${option}`)}
              </span>
            </label>
          ))}
        </div>
        <Button
          variant="secondary"
          className="mt-5"
          onClick={() => preview(defaultBrandPalette)}
        >
          {t("settings.reset")}
        </Button>
      </fieldset>
    </section>
  );
};
