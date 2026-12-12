import type { TFunction } from "i18next";
import { z } from "zod";

export function loginSchema(t: TFunction<"auth">) {
  return z.object({
    email: z
      .string()
      .trim()
      .min(1, t("validation.emailRequired"))
      .pipe(z.email(t("validation.emailInvalid"))),
    password: z.string().min(1, t("validation.passwordRequired")),
  });
}
