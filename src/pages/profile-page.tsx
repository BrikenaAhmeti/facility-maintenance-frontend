import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { NewPasswordFields } from "@/components/molecules/new-password-fields";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import {
  useAuthAction,
  useChangePassword,
} from "@/features/auth/api/use-auth-action";
import { useAuth } from "@/features/auth/auth-context";
import { authErrorMessage } from "@/features/auth/auth-error";
import {
  changePasswordSchema,
  profileSchema,
} from "@/features/auth/auth-schemas";
import { languages } from "@/lib/i18n";
import { useFormValidation } from "@/lib/use-form-validation";

const profileValues = ({ fullName, phone, language }: CurrentUser) => {
  return { fullName, phone: phone ?? "", language };
};

const ProfileDetails = ({ user }: { user: CurrentUser }) => {
  const { t, i18n } = useTranslation("auth");
  const { t: common } = useTranslation("common");
  const { saveProfile } = useAuth();
  const showToast = useToast();
  const languageId = useId();
  const { submit, pending, error } = useAuthAction(saveProfile);
  const { field, validate, reset } = useFormValidation(
    profileSchema(t),
    profileValues(user),
  );
  const { error: languageError, ...languageInput } = field("language");

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <h2 className="text-lg font-semibold">{t("profile.details")}</h2>
      <form
        className="mt-4"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          const form = validate();
          if (!form.success) return;
          const result = await submit(form.data);
          if (result.success) {
            reset(profileValues(result.data));
            showToast({
              message: i18n.t("auth:profile.saved"),
              tone: "success",
            });
          }
        }}
      >
        <fieldset disabled={pending} className="grid gap-4">
          <FormField
            {...field("fullName")}
            label={t("profile.fullName")}
            autoComplete="name"
            required
          />
          <FormField
            {...field("phone")}
            label={t("profile.phone")}
            type="tel"
            autoComplete="tel"
          />
          <div className="grid gap-1.5">
            <label
              htmlFor={languageId}
              className="text-sm font-medium text-slate-900"
            >
              {common("language.label")}
            </label>
            <select
              {...languageInput}
              id={languageId}
              aria-invalid={Boolean(languageError)}
              aria-describedby={
                languageError ? languageId + "-error" : undefined
              }
              className="w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:bg-slate-100"
            >
              {languages.map((language) => (
                <option key={language} value={language} lang={language}>
                  {language === "en"
                    ? common("language.en.name")
                    : common("language.sq.name")}
                </option>
              ))}
            </select>
            {languageError ? (
              <p id={languageId + "-error"} className="text-sm text-red-700">
                {languageError}
              </p>
            ) : null}
          </div>
          {error ? (
            <p role="alert" className="text-sm text-red-700">
              {authErrorMessage(t, error, "errors.saveProfile")}
            </p>
          ) : null}
          <Button
            type="submit"
            loading={pending}
            className="justify-self-start"
          >
            {t("profile.save")}
          </Button>
        </fieldset>
      </form>
    </section>
  );
};

const ProfilePassword = () => {
  const { t } = useTranslation("auth");
  const showToast = useToast();
  const { submit, pending, error } = useChangePassword();
  const { field, validate } = useFormValidation(changePasswordSchema(t), {
    currentPassword: "",
    password: "",
    confirmation: "",
  });

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <h2 className="text-lg font-semibold">{t("profile.password")}</h2>
      <form
        className="mt-4"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          const form = validate();
          if (!form.success) return;
          const { currentPassword, password } = form.data;
          const result = await submit({
            currentPassword,
            newPassword: password,
          });
          if (result.success) {
            showToast({ message: t("resetComplete"), tone: "success" });
          }
        }}
      >
        <fieldset disabled={pending} className="grid gap-4">
          <FormField
            {...field("currentPassword")}
            label={t("profile.currentPassword")}
            type="password"
            autoComplete="current-password"
            required
          />
          <NewPasswordFields
            password={field("password")}
            confirmation={field("confirmation")}
          />
          {error ? (
            <p role="alert" className="text-sm text-red-700">
              {authErrorMessage(t, error, "errors.changePassword")}
            </p>
          ) : null}
          <Button
            type="submit"
            loading={pending}
            className="justify-self-start"
          >
            {t("profile.changePassword")}
          </Button>
        </fieldset>
      </form>
    </section>
  );
};

export const ProfilePage = () => {
  const { t } = useTranslation("auth");
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div className="max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("profile.title")}
      </h1>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <ProfileDetails key={user.userId} user={user} />
        <ProfilePassword />
      </div>
    </div>
  );
};
