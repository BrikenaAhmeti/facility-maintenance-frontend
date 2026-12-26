import { z } from "zod";
import { pageSchema } from "@/lib/page-schema";

export const failedDeliverySchema = z.object({
  id: z.uuid(),
  eventId: z.string().nullable(),
  type: z.string().nullable(),
  version: z.number().int().positive().nullable(),
  producer: z.string().nullable(),
  reason: z.enum(["rejected", "delivery_limit", "other"]),
  status: z.enum(["failed", "retrying", "resolved"]),
  retryable: z.boolean(),
  retryCount: z.number().int().nonnegative(),
  failedAt: z.iso.datetime({ offset: true }),
});

export const failedDeliveryPage = pageSchema(failedDeliverySchema);
export type FailedDelivery = z.output<typeof failedDeliverySchema>;

export const failedDeliverySearch = z.object({
  page: z.number().int().min(1).max(2_147_483_647).optional().catch(undefined),
});
