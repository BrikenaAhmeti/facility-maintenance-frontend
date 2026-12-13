import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { useAuthAction } from "@/features/auth/api/use-auth-action";
import { useAuth } from "@/features/auth/auth-context";
import { authErrorMessage } from "@/features/auth/auth-error";
import { loginSchema } from "@/features/auth/auth-schemas";
import { roleHomes } from "@/features/auth/roles";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

const LoginLockout = ({ retryAt }: { retryAt: number }) => {
  const { t } = useTranslation("auth");
  const [now, setNow] = useState(Date.now);
  const minutes = Math.max(0, Math.ceil((retryAt - now) / 60_000));

  useEffect(() => {
    if (!minutes) return;

    const nextMinute = retryAt - (minutes - 1) * 60_000;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, nextMinute - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [minutes, now, retryAt]);

  if (!minutes) return null;
  return (
    <p role="alert" className="text-sm text-red-700">
      {t("errors.lockedFor", { count: minutes })}
    </p>
  );
};

export const LoginPage = () => {
  const { t } = useTranslation("auth");
  const { t: registration } = useTranslation("registration");
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const { submit, pending, error } = useAuthAction(signIn);
  const [attemptedEmail, setAttemptedEmail] = useState("");
  const { field, validate } = useFormValidation(loginSchema(t), {
    email: "",
    password: "",
  });
  const email = field("email");
  const failedWithLock =
    error instanceof ApiError && error.code === "AUTH_LOCKED";
  const visibleError =
    failedWithLock && email.value.trim().toLowerCase() !== attemptedEmail
      ? null
      : error;
  const retryAt = failedWithLock ? error.retryAt : undefined;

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
          setAttemptedEmail(form.data.email.toLowerCase());
          const result = await submit(form.data);
          if (result.success) {
            await navigate({ to: roleHomes[result.data.role], replace: true });
          }
        }}
      >
        <FormField
          {...email}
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
        {visibleError ? (
          retryAt === undefined ? (
            <p role="alert" className="text-sm text-red-700">
              {authErrorMessage(t, visibleError, "errors.signIn")}
            </p>
          ) : (
            <LoginLockout key={retryAt} retryAt={retryAt} />
          )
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
        <Link
          to="/register"
          className="justify-self-start rounded-sm text-sm font-medium text-blue-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          {registration("wizard.title")}
        </Link>
      </form>
    </>
  );
};
