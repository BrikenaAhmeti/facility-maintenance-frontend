import { useId, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { FormField } from "@/components/molecules/form-field";
import { PasswordRules } from "@/components/molecules/password-rules";

type FieldProps = Pick<
  ComponentProps<typeof FormField>,
  "name" | "onChange" | "onBlur" | "error"
> & { value: string };

export const NewPasswordFields = ({
  password,
  confirmation,
}: {
  password: FieldProps;
  confirmation: FieldProps;
}) => {
  const { t } = useTranslation("auth");
  const rulesId = useId();
  return (
    <>
      <FormField
        {...password}
        label={t("newPassword")}
        type="password"
        autoComplete="new-password"
        aria-describedby={rulesId}
        required
      />
      <PasswordRules
        id={rulesId}
        password={password.value}
        confirmation={confirmation.value}
      />
      <FormField
        {...confirmation}
        label={t("confirmPassword")}
        type="password"
        autoComplete="new-password"
        required
      />
    </>
  );
};
