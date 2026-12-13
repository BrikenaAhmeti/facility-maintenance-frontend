import { useTranslation } from "react-i18next";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { languages } from "@/lib/i18n";
import type { FormControl } from "@/lib/use-form-validation";

export const InvitationFields = ({
  field,
  emailError,
}: {
  field: (name: "fullName" | "email" | "phone" | "language") => FormControl;
  emailError?: string;
}) => {
  const { t } = useTranslation("auth");
  const { t: common } = useTranslation("common");
  const email = field("email");
  return (
    <>
      <FormField
        {...field("fullName")}
        label={t("profile.fullName")}
        autoComplete="name"
        required
      />
      <FormField
        {...email}
        label={t("email")}
        type="email"
        autoComplete="email"
        error={emailError ?? email.error}
        required
      />
      <FormField
        {...field("phone")}
        label={t("profile.phone")}
        type="tel"
        autoComplete="tel"
      />
      <SelectField {...field("language")} label={common("language.label")}>
        {languages.map((language) => (
          <option key={language} value={language}>
            {common(`language.${language}.name`)}
          </option>
        ))}
      </SelectField>
    </>
  );
};
