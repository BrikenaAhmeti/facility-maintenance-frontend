import type { TFunction } from "i18next";
import { z } from "zod";
import { pageSchema } from "@/lib/page-schema";

export const activityTimeZone = "Europe/Tirane";
export const activityOutcomes = [
  "succeeded",
  "failed",
  "denied",
  "requested",
] as const;

const activityRecord = z.object({
  eventId: z.string(),
  actor: z.string(),
  clientId: z.uuid().nullable(),
  action: z.string(),
  target: z.object({ type: z.string(), id: z.string() }),
  outcome: z.enum(activityOutcomes),
  correlationId: z.string(),
  occurredAt: z.iso.datetime({ offset: true }),
  changedFields: z.array(z.string()),
});

export const activityPageSchema = pageSchema(activityRecord);
export type ActivityRecord = z.output<typeof activityRecord>;

const searchText = z
  .preprocess(
    (value) =>
      typeof value === "number" || typeof value === "boolean"
        ? String(value)
        : value,
    z.string().trim().min(1).max(128),
  )
  .optional()
  .catch(undefined);

export const activitySearchSchema = z.object({
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  action: searchText,
  actor: searchText,
  entity: searchText,
  outcome: z.enum(activityOutcomes).optional().catch(undefined),
  clientId: z
    .uuid()
    .transform((id) => id.toLowerCase())
    .optional()
    .catch(undefined),
  page: z.int().min(1).max(2_147_483_647).optional().catch(undefined),
});

export type ActivitySearch = z.output<typeof activitySearchSchema>;
export type ActivityFilters = Omit<ActivitySearch, "clientId" | "page">;

export const activityFilterForm = (t: TFunction<"activity">) => {
  const date = z
    .string()
    .refine(
      (value) => !value || z.iso.date().safeParse(value).success,
      t("errors.date"),
    );
  return z
    .object({
      from: date,
      to: date,
      action: z.string().trim().max(128, t("errors.filterLength")),
      actor: z.string().trim().max(128, t("errors.filterLength")),
      entity: z.string().trim().max(128, t("errors.filterLength")),
      outcome: z.enum(["", ...activityOutcomes]),
      clientId: z
        .string()
        .trim()
        .refine(
          (value) => !value || z.uuid().safeParse(value).success,
          t("errors.clientId"),
        ),
    })
    .refine(({ from, to }) => !from || !to || from <= to, {
      path: ["to"],
      message: t("errors.dateRange"),
    })
    .transform((values) => activitySearchSchema.parse(values));
};

const dayFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: activityTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export const activityDay = (timestamp: string) =>
  dayFormat.format(new Date(timestamp));

export const matchesActivity = (
  entry: ActivityRecord,
  { from, to, action, actor, entity, outcome }: ActivityFilters,
) => {
  const day = from || to ? activityDay(entry.occurredAt) : "";
  return (
    (!from || day >= from) &&
    (!to || day <= to) &&
    (!action || entry.action.toLowerCase().includes(action.toLowerCase())) &&
    (!actor || entry.actor.toLowerCase().includes(actor.toLowerCase())) &&
    (!entity ||
      entry.target.type.toLowerCase().includes(entity.toLowerCase()) ||
      entry.target.id.toLowerCase().includes(entity.toLowerCase())) &&
    (!outcome || entry.outcome === outcome)
  );
};
