import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { useAuthAction } from "@/features/auth/api/use-auth-action";
import { useAuth } from "@/features/auth/auth-context";
import { authErrorMessage } from "@/features/auth/auth-error";
import { loginSchema } from "@/features/auth/auth-schemas";
import { roleHomes } from "@/features/auth/roles";
import { ApiError, isOrganizationSuspended } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

const loginLink =
  "rounded-sm text-sm font-semibold text-brand-accent-text underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-accent-text";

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
  const { t: billing } = useTranslation("billing");
  const navigate = useNavigate();
  const { setupLayout } = useSearch({ from: "/auth-layout/login" });
  const { signIn, suspended, expired } = useAuth();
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
      <h1 className="text-4xl leading-tight">{t("signIn")}</h1>
      {suspended && !visibleError && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {t("errors.suspended")}
        </p>
      )}
      {expired && !visibleError && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {t("errors.sessionExpired")}
        </p>
      )}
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
            const { role } = result.data;
            const setup = setupLayout && role === "client_admin";
            await navigate({
              to: setup ? "/client/layout" : roleHomes[role],
              search: setup ? { setup: true } : undefined,
              replace: true,
            });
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
      </form>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-brand-border pt-4">
        <Link to="/forgot-password" className={loginLink}>
          {t("forgotPassword")}
        </Link>
        <Link to="/register" className={loginLink}>
          {registration("wizard.title")}
        </Link>
        {(suspended || isOrganizationSuspended(visibleError)) && (
          <Link to="/subscription-recovery" className={loginLink}>
            {billing("recovery.title")}
          </Link>
        )}
      </div>
    </>
  );
};
