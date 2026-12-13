import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { languages } from "@/lib/i18n";

export const LanguageSwitcher = () => {
  const { t, i18n } = useTranslation("common");

  return (
    <div
      role="group"
      aria-label={t("language.label")}
      className="flex shrink-0 gap-1"
    >
      {languages.map((language) => {
        const selected = i18n.resolvedLanguage === language;

        return (
          <Button
            key={language}
            size="sm"
            variant={selected ? "primary" : "secondary"}
            lang={language}
            aria-pressed={selected}
            aria-label={t(`language.${language}.name`)}
            onClick={() => void i18n.changeLanguage(language)}
          >
            {t(`language.${language}.short`)}
          </Button>
        );
      })}
    </div>
  );
};
