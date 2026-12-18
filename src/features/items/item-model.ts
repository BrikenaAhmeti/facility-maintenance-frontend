import { z } from "zod";

export const itemId = z.string().regex(/^[a-f0-9]{24}$/i);

const itemSchema = z.object({
  id: itemId,
  name: z.string(),
});

export const itemsSchema = z.array(itemSchema);

export type Item = z.output<typeof itemSchema>;
