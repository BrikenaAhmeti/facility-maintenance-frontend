import { Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { useForgotPassword } from "@/features/auth/api/use-auth-action";
import { authErrorMessage } from "@/features/auth/auth-error";
import { forgotPasswordSchema } from "@/features/auth/auth-schemas";
import { useFormValidation } from "@/lib/use-form-validation";

export const ForgotPasswordPage = () => {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const showToast = useToast();
  const { submit, pending, error } = useForgotPassword();
  const { field, validate } = useFormValidation(forgotPasswordSchema(t), {
    email: "",
  });

  return (
    <>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        {t("forgotPassword")}
      </h1>
      <form
        className="mt-6 grid gap-4"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          const form = validate();
          if (!form.success) return;
          const result = await submit(form.data);
          if (result.success) {
            showToast({ message: t("resetCodeSent"), tone: "info" });
            await navigate({ to: "/reset-password" });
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
        {error ? (
          <p role="alert" className="text-sm text-red-700">
            {authErrorMessage(t, error, "errors.sendResetCode")}
          </p>
        ) : null}
        <Button type="submit" className="w-full" loading={pending}>
          {t("sendResetCode")}
        </Button>
      </form>
      <Link
        to="/login"
        className="mt-4 inline-block text-sm font-medium text-blue-800 underline underline-offset-4"
      >
        {t("goToSignIn")}
      </Link>
    </>
  );
};
