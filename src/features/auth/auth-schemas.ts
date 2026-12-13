import type { TFunction } from "i18next";
import { z } from "zod";
import {
  checkPassword,
  passwordMaxLength,
  passwordMinLength,
} from "@/features/auth/password-rules";
import { languages } from "@/lib/i18n";

const email = (t: TFunction<"auth">) => {
  return z
    .string()
    .trim()
    .min(1, t("validation.emailRequired"))
    .pipe(
      z
        .email(t("validation.emailInvalid"))
        .max(254, t("validation.emailInvalid")),
    );
};

const newPasswords = (t: TFunction<"auth">) => {
  return {
    password: z.string().refine(
      (password) => {
        const { validLength, nonWhitespace } = checkPassword(password);
        return validLength && nonWhitespace;
      },
      t("validation.newPassword", {
        min: passwordMinLength,
        max: passwordMaxLength,
      }),
    ),
    confirmation: z.string().min(1, t("validation.confirmPassword")),
  };
};

export const profileSchema = (t: TFunction<"auth">) => {
  return z.object({
    fullName: z
      .string()
      .trim()
      .min(1, t("validation.nameRequired"))
      .refine(
        (name) => Array.from(name).length <= 120,
        t("validation.nameLength"),
      ),
    phone: z
      .string()
      .trim()
      .refine(
        (phone) => Array.from(phone).length <= 32,
        t("validation.phoneLength"),
      )
      .transform((phone) => phone || null),
    language: z.enum(languages, t("validation.language")),
  });
};

export const invitationRecipientSchema = (t: TFunction<"auth">) => {
  return profileSchema(t).extend({
    email: email(t).transform((value) => value.toLowerCase()),
  });
};

export const invitationDefaults = (language?: string) => {
  return {
    fullName: "",
    email: "",
    phone: "",
    language: language === "sq" ? "sq" : "en",
  };
};

export const changePasswordSchema = (t: TFunction<"auth">) => {
  return z
    .object({
      currentPassword: z.string().min(1, t("validation.currentPassword")),
      ...newPasswords(t),
    })
    .refine(passwordsMatch, {
      path: ["confirmation"],
      message: t("validation.passwordsMatch"),
    });
};

const passwordsMatch = (values: { password: string; confirmation: string }) => {
  return values.password === values.confirmation;
};

export const loginSchema = (t: TFunction<"auth">) => {
  return z.object({
    email: email(t),
    password: z.string().min(1, t("validation.passwordRequired")),
  });
};

export const activationSchema = (t: TFunction<"auth">) => {
  return z.object(newPasswords(t)).refine(passwordsMatch, {
    path: ["confirmation"],
    message: t("validation.passwordsMatch"),
  });
};

export const forgotPasswordSchema = (t: TFunction<"auth">) => {
  return z.object({ email: email(t) });
};

export const resetPasswordSchema = (t: TFunction<"auth">) => {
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
};
