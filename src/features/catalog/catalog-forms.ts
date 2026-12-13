import type { TFunction } from "i18next";
import { z } from "zod";
import type {
  CatalogCategory,
  ItemType,
} from "@/features/catalog/catalog-model";

export const itemTypeFormSchema = (
  t: TFunction<"catalog">,
  categories: readonly CatalogCategory[],
  itemType?: ItemType,
) => {
  const name = z
    .string()
    .trim()
    .refine(
      (value) => value.length > 0 && Array.from(value).length <= 120,
      t("errors.name"),
    );
  return z
    .object({
      category: z
        .string()
        .refine(
          (code) =>
            Boolean(itemType) ||
            categories.some((category) => category.code === code),
          t("errors.category"),
        ),
      nameEn: name,
      nameSq: name,
    })
    .transform(({ category, nameEn, nameSq }) => ({
      category,
      name: { en: nameEn, sq: nameSq },
    }));
};
