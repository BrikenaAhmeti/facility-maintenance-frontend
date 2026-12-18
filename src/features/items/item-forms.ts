import type { TFunction } from "i18next";
import { z } from "zod";

export const addItemsForm = (t: TFunction<"layout">) =>
  z.object({
    itemTypeId: z.string().regex(/^[a-f0-9]{24}$/i, t("items.errors.itemType")),
    quantity: z
      .string()
      .trim()
      .refine(
        (value) =>
          /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 50,
        t("items.errors.quantity"),
      )
      .transform(Number),
  });

export const renameItemForm = (t: TFunction<"layout">) =>
  z.object({
    name: z
      .string()
      .trim()
      .refine(
        (value) => value.length > 0 && Array.from(value).length <= 160,
        t("items.errors.name"),
      ),
  });
