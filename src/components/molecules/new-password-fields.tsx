import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { FormField } from "@/components/molecules/form-field";

type FieldProps = Pick<
  ComponentProps<typeof FormField>,
  "name" | "value" | "onChange" | "onBlur" | "error"
>;

export function NewPasswordFields({
  password,
  confirmation,
}: {
  password: FieldProps;
  confirmation: FieldProps;
}) {
  const { t } = useTranslation("auth");
  return (
    <>
      <FormField
        {...password}
        label={t("newPassword")}
        type="password"
        autoComplete="new-password"
        required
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
}
