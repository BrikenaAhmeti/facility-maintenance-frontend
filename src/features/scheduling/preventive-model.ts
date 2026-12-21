import type { TFunction } from "i18next";
import { z } from "zod";
import { clientId } from "@/features/clients/client-model";
import {
  reportFormSchema,
  type ReportInput,
} from "@/features/work-orders/report-form";
import { workOrderPriorities } from "@/features/work-orders/work-order-model";

const timestamp = z.iso.datetime({ offset: true });
const targetId = z.string().min(1).max(128);
const report = z
  .object({
    title: z.string(),
    description: z.string(),
    priority: z.enum(workOrderPriorities).default("normal"),
    nodeId: targetId.optional(),
    itemId: targetId.optional(),
    category: z.string().optional(),
  })
  .refine(({ nodeId, itemId, category }) =>
    itemId ? !nodeId : Boolean(nodeId && category),
  );

export const preventiveVisitSchema = z.object({
  id: z.uuid(),
  clientId,
  report,
  intervalDays: z.int().min(1).max(3650),
  nextRunAt: timestamp,
  paused: z.boolean(),
  retryAt: timestamp.nullish(),
  blockedReason: z.string().nullish(),
});

export const preventiveVisitsSchema = z.array(preventiveVisitSchema);
export type PreventiveVisit = z.output<typeof preventiveVisitSchema>;

export const preventiveSearchSchema = z.object({
  clientId: clientId
    .transform((id) => id.toLowerCase())
    .optional()
    .catch(undefined),
  state: z.enum(["active", "paused"]).optional().catch(undefined),
  page: z.int().min(1).max(2_147_483_647).optional().catch(undefined),
});
export type PreventiveSearch = z.output<typeof preventiveSearchSchema>;

const clientFilter = (t: TFunction<"preventive">) =>
  z
    .string()
    .trim()
    .refine(
      (value) => !value || clientId.safeParse(value).success,
      t("errors.clientId"),
    );

export const preventiveFiltersForm = (t: TFunction<"preventive">) =>
  z
    .object({
      clientId: clientFilter(t),
      state: z.enum(["", "active", "paused"]),
    })
    .transform((values) => preventiveSearchSchema.parse(values));

export const localVisitTime = (timestamp: string) => {
  const date = new Date(timestamp);
  const local = date.getTime() - date.getTimezoneOffset() * 60_000;
  return new Date(local).toISOString().slice(0, 16);
};

export const preventiveVisitForm = (
  t: TFunction<"preventive">,
  orders: TFunction<"work-orders">,
  existingTarget?: PreventiveVisit["report"],
) =>
  z.intersection(
    reportFormSchema(orders, existingTarget),
    z.object({
      intervalDays: z
        .string()
        .trim()
        .refine(
          (value) =>
            /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 3650,
          t("errors.interval"),
        )
        .transform(Number),
      nextRunAt: z
        .string()
        .refine((value) => {
          const date = new Date(value);
          return (
            Number.isFinite(date.getTime()) &&
            localVisitTime(date.toISOString()) === value
          );
        }, t("errors.nextRun"))
        .transform((value) => new Date(value).toISOString()),
    }),
  );

export type PreventiveTiming = Pick<
  PreventiveVisit,
  "intervalDays" | "nextRunAt"
>;
export type PreventiveVisitChange =
  | { type: "create"; body: ReportInput & PreventiveTiming }
  | {
      type: "update";
      id: string;
      body: Partial<PreventiveTiming> & {
        report?: ReportInput;
        paused?: boolean;
      };
    };

export const preventiveProblem = (code?: string | null) => {
  switch (code) {
    case "ITEM_NOT_COVERED":
    case "NODE_NOT_COVERED":
      return "errors.coverage";
    case "CATEGORY_NOT_COVERED":
    case "CATEGORY_INVALID":
      return "errors.category";
    case "CLIENT_PLAN_REQUIRED":
    case "WORK_ORDER_SITE_INACTIVE":
      return "errors.plan";
    case "CLIENT_PLAN_UNAVAILABLE":
    case "PROPERTY_SNAPSHOT_UNAVAILABLE":
    case "SLA_RULE_UNAVAILABLE":
      return "errors.syncing";
    case "ITEM_NOT_FOUND":
    case "NODE_NOT_FOUND":
      return "errors.target";
  }
};
