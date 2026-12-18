import { z } from "zod";

export const workOrderPriorities = ["low", "normal", "high", "urgent"] as const;
export const workOrderId = z.uuid();

export const reportedWorkOrderSchema = z.object({
  id: workOrderId,
  number: z.string().min(1),
});

export const workOrderSchema = reportedWorkOrderSchema.extend({
  title: z.string(),
  description: z.string(),
  priority: z.enum(workOrderPriorities),
  status: z.enum([
    "reported",
    "assigned",
    "in_progress",
    "waiting_parts",
    "done",
    "confirmed",
    "reopened",
    "cancelled",
  ]),
  locationPath: z.array(z.object({ name: z.string() })),
});

export type ReportedWorkOrder = z.output<typeof reportedWorkOrderSchema>;
