import { z } from "zod";

const count = z.number().int().nonnegative();

export const dashboardSummarySchema = z.object({
  total: count,
  open: count,
  overdue: count,
  urgent: count,
  workload: count,
  averageFirstAcknowledgementMinutes: z.number().nullable(),
  averageCompletionMinutes: z.number().nullable(),
});

export const technicianMetricsSchema = z.array(
  dashboardSummarySchema.extend({ userId: z.string() }),
);

export type DashboardSummary = z.output<typeof dashboardSummarySchema>;
export const reportingPeriods = ["day", "month", "year"] as const;
export type ReportingPeriod = (typeof reportingPeriods)[number];

const reportingDateFormatter = new Intl.DateTimeFormat("en", {
  timeZone: "Europe/Tirane",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export const reportingDate = (time: Date) => {
  const parts = Object.fromEntries(
    reportingDateFormatter
      .formatToParts(time)
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
};

export const reportingDates = (date: Date) => {
  const day = reportingDate(date);
  return { day, month: day.slice(0, 7), year: day.slice(0, 4) };
};
