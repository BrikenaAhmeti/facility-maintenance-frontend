import { Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { NewPasswordFields } from "@/components/molecules/new-password-fields";
import { useResetPassword } from "@/features/auth/api/use-auth-action";
import { authErrorMessage } from "@/features/auth/auth-error";
import { resetPasswordSchema } from "@/features/auth/auth-schemas";
import { useFormValidation } from "@/lib/use-form-validation";

export const ResetPasswordPage = () => {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const showToast = useToast();
  const { submit, pending, error } = useResetPassword();
  const { field, validate } = useFormValidation(resetPasswordSchema(t), {
    email: "",
    code: "",
    password: "",
    confirmation: "",
  });

  return (
    <>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        {t("resetPassword")}
      </h1>
      <form
        className="mt-6 grid gap-4"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          const form = validate();
          if (!form.success) return;
          const { email, code, password } = form.data;
          const result = await submit({ email, code, password });
          if (result.success) {
            showToast({ message: t("resetComplete"), tone: "success" });
            await navigate({ to: "/login", replace: true });
          }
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
          {...field("code")}
          label={t("resetCode")}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
        />
        <NewPasswordFields
          password={field("password")}
          confirmation={field("confirmation")}
        />
        {error ? (
          <p role="alert" className="text-sm text-red-700">
            {authErrorMessage(t, error, "errors.resetPassword")}
          </p>
        ) : null}
        <Button type="submit" className="w-full" loading={pending}>
          {t("resetPassword")}
        </Button>
      </form>
      <Link
        to="/forgot-password"
        className="mt-4 inline-block text-sm font-medium text-blue-800 underline underline-offset-4"
      >
        {t("sendResetCode")}
      </Link>
    </>
  );
};
