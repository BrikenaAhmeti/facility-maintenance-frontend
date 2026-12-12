import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { loginSchema } from "@/features/auth/login-schema";
import { useFormValidation } from "@/lib/use-form-validation";

export function LoginPage() {
  const { t } = useTranslation("auth");
  const { field, validate } = useFormValidation(loginSchema(t), {
    email: "",
    password: "",
  });

  return (
    <>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        {t("signIn")}
      </h1>
      <form
        className="mt-6 grid gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          validate();
        }}
      >
        <FormField
          {...field("email")}
          label={t("email")}
          type="email"
          autoComplete="username"
          required
        />
        <FormField
          {...field("password")}
          label={t("password")}
          type="password"
          autoComplete="current-password"
          required
        />
        <Button type="submit" className="mt-2 w-full" disabled>
          {t("signIn")}
        </Button>
      </form>
    </>
  );
}
