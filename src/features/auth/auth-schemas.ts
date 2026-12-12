import type { TFunction } from "i18next";
import { z } from "zod";

function email(t: TFunction<"auth">) {
  return z
    .string()
    .trim()
    .min(1, t("validation.emailRequired"))
    .pipe(
      z
        .email(t("validation.emailInvalid"))
        .max(254, t("validation.emailInvalid")),
    );
}

function newPasswords(t: TFunction<"auth">) {
  return {
    password: z.string().refine((password) => {
      const length = Array.from(password).length;
      return length >= 15 && length <= 128 && /\S/u.test(password);
    }, t("validation.newPassword")),
    confirmation: z.string().min(1, t("validation.confirmPassword")),
  };
}

function passwordsMatch(values: { password: string; confirmation: string }) {
  return values.password === values.confirmation;
}

export function loginSchema(t: TFunction<"auth">) {
  return z.object({
    email: email(t),
    password: z.string().min(1, t("validation.passwordRequired")),
  });
}

export function activationSchema(t: TFunction<"auth">) {
  return z.object(newPasswords(t)).refine(passwordsMatch, {
    path: ["confirmation"],
    message: t("validation.passwordsMatch"),
  });
}

export function forgotPasswordSchema(t: TFunction<"auth">) {
  return z.object({ email: email(t) });
}

export function resetPasswordSchema(t: TFunction<"auth">) {
  return z
    .object({
      email: email(t),
      code: z.string().regex(/^[0-9]{6}$/, t("validation.resetCode")),
      ...newPasswords(t),
    })
    .refine(passwordsMatch, {
      path: ["confirmation"],
      message: t("validation.passwordsMatch"),
    });
}
