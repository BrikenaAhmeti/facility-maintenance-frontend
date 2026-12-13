import { z } from "zod";

const localizedName = z.object({ en: z.string(), sq: z.string() });

const categorySchema = z.object({
  code: z.string(),
  name: localizedName,
});

export const itemTypeSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/i),
  name: localizedName,
  category: z.string(),
  clientId: z.string().nullable(),
  active: z.boolean(),
});

export const categoriesSchema = z.array(categorySchema);
export const itemTypesSchema = z.array(itemTypeSchema);

export type CatalogCategory = z.output<typeof categorySchema>;
export type ItemType = z.output<typeof itemTypeSchema>;

export const catalogName = (
  { name }: Pick<ItemType, "name">,
  language?: string,
) => name[language === "sq" ? "sq" : "en"];
