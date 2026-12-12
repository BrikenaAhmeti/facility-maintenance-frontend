import { Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { useAuthAction } from "@/features/auth/api/use-auth-action";
import { useAuth } from "@/features/auth/auth-context";
import { authErrorMessage } from "@/features/auth/auth-error";
import { loginSchema } from "@/features/auth/auth-schemas";
import { roleHomes } from "@/features/auth/roles";
import { useFormValidation } from "@/lib/use-form-validation";

export function LoginPage() {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const { submit, pending, error } = useAuthAction(signIn);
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
        onSubmit={async (event) => {
          event.preventDefault();
          const form = validate();
          if (!form.success) return;
          const result = await submit(form.data);
          if (result.success) {
            await navigate({ to: roleHomes[result.data.role], replace: true });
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
          {...field("password")}
          label={t("password")}
          type="password"
          autoComplete="current-password"
          required
        />
        {error ? (
          <p role="alert" className="text-sm text-red-700">
            {authErrorMessage(t, error, "errors.signIn")}
          </p>
        ) : null}
        <Button type="submit" className="mt-2 w-full" loading={pending}>
          {t("signIn")}
        </Button>
        <Link
          to="/forgot-password"
          className="justify-self-start rounded-sm text-sm font-medium text-blue-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          {t("forgotPassword")}
        </Link>
      </form>
    </>
  );
}
