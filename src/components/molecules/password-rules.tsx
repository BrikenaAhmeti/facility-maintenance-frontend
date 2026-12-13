import { useTranslation } from "react-i18next";
import {
  checkPassword,
  passwordMaxLength,
  passwordMinLength,
} from "@/features/auth/password-rules";

export const PasswordRules = ({
  id,
  password,
  confirmation,
}: {
  id: string;
  password: string;
  confirmation: string;
}) => {
  const { t } = useTranslation("auth");
  const { validLength, nonWhitespace } = checkPassword(password);
  const requirements = [
    {
      label: t("passwordRules.length", {
        min: passwordMinLength,
        max: passwordMaxLength,
      }),
      met: validLength,
    },
    { label: t("passwordRules.nonWhitespace"), met: nonWhitespace },
    {
      label: t("passwordRules.match"),
      met: password.length > 0 && password === confirmation,
    },
  ];

  return (
    <ul
      id={id}
      aria-label={t("passwordRules.label")}
      className="grid gap-1 text-sm"
    >
      {requirements.map(({ label, met }) => (
        <li key={label} className={met ? "text-green-800" : "text-slate-600"}>
          <span aria-hidden="true" className="inline-block w-5 text-center">
            {met ? "✓" : "○"}
          </span>
          <span className="sr-only">
            {met ? t("passwordRules.met") : t("passwordRules.unmet")}{" "}
          </span>
          {label}
        </li>
      ))}
    </ul>
  );
};
