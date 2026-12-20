import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { NewPasswordFields } from "@/components/molecules/new-password-fields";
import { useActivation } from "@/features/auth/api/use-auth-action";
import { authErrorMessage } from "@/features/auth/auth-error";
import { activationSchema } from "@/features/auth/auth-schemas";
import { useFormValidation } from "@/lib/use-form-validation";

export const ActivateAccountPage = () => {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const showToast = useToast();
  const { token } = useSearch({ from: "/auth-layout/activate" });
  const { submit, pending, error } = useActivation();
  const { field, validate } = useFormValidation(activationSchema(t), {
    password: "",
    confirmation: "",
  });

  return (
    <>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        {t("activate")}
      </h1>
      {token && token.length <= 256 ? (
        <form
          className="mt-6 grid gap-4"
          noValidate
          onSubmit={async (event) => {
            event.preventDefault();
            const form = validate();
            if (!form.success) return;
            const result = await submit({
              token,
              password: form.data.password,
            });
            if (result.success) {
              showToast({ message: t("activationComplete"), tone: "success" });
              await navigate({
                to: "/login",
                search: { setupLayout: true },
                replace: true,
              });
            }
          }}
        >
          <NewPasswordFields
            password={field("password")}
            confirmation={field("confirmation")}
          />
          {error ? (
            <p role="alert" className="text-sm text-red-700">
              {authErrorMessage(t, error, "errors.activate")}
            </p>
          ) : null}
          <Button type="submit" className="w-full" loading={pending}>
            {t("activate")}
          </Button>
        </form>
      ) : (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {t("errors.invalidInvitation")}
        </p>
      )}
      <Link
        to="/login"
        className="mt-4 inline-block text-sm font-medium text-blue-800 underline underline-offset-4"
      >
        {t("goToSignIn")}
      </Link>
    </>
  );
};
