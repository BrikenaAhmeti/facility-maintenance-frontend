import { z } from "zod";

export const listPageSize = 10;

export const pageSchema = <T>(row: z.ZodType<T>) => {
  return z.object({
    data: z.array(row),
    meta: z.object({
      page: z.number().int().positive(),
      pageSize: z.number().int().positive(),
      total: z.number().int().nonnegative(),
      totalPages: z.number().int().nonnegative(),
    }),
  });
};
