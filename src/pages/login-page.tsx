import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";

export function LoginPage() {
  const { t } = useTranslation("auth");

  return (
    <>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        {t("signIn")}
      </h1>
      <form className="mt-6 grid gap-4">
        <FormField
          label={t("email")}
          name="email"
          type="email"
          autoComplete="username"
          required
        />
        <FormField
          label={t("password")}
          name="password"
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
