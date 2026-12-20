import { z } from "zod";

export const scheduleDate = z.iso.date();
const windowSchema = z.object({
  startMinute: z.int().min(0).max(1439),
  endMinute: z.int().min(1).max(1440),
});

export const shiftSchema = windowSchema.extend({
  cityCode: z.string(),
  weekday: z.int().min(1).max(7),
  technicianId: z.uuid(),
});

const occurrenceSchema = shiftSchema.extend({
  id: z.uuid(),
  date: scheduleDate,
  replacementId: z.uuid().nullable(),
  effectiveId: z.uuid(),
  available: z.boolean(),
});

export const absenceSchema = z.object({
  technicianId: z.uuid(),
  date: scheduleDate,
});
export const scheduleSchema = z.object({
  orgId: z.uuid().nullable(),
  weekStart: scheduleDate,
  timeZone: z.string(),
  templates: z.array(windowSchema).min(1),
  occurrences: z.array(occurrenceSchema),
  absences: z.array(absenceSchema),
  technicians: z.array(
    z.object({
      userId: z.uuid(),
      cityCodes: z.array(z.string()),
      skills: z.array(z.string()),
      allSkills: z.boolean(),
    }),
  ),
  notifyAllQualified: z.boolean(),
});

export type Schedule = z.infer<typeof scheduleSchema>;
export type Shift = z.infer<typeof shiftSchema>;
export type Occurrence = z.infer<typeof occurrenceSchema>;
export type Absence = z.infer<typeof absenceSchema>;

export const addScheduleDays = (date: string, days: number) => {
  const value = new Date(date + "T00:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

export const shiftTime = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

export const clockMinute = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

export const availability = (entries: Occurrence[]) => {
  const ordered = entries
    .filter(({ available }) => available)
    .sort((a, b) => a.startMinute - b.startMinute);
  const gaps: { startMinute: number; endMinute: number }[] = [];
  let coveredThrough = 0;
  for (const { startMinute, endMinute } of ordered) {
    if (startMinute > coveredThrough)
      gaps.push({ startMinute: coveredThrough, endMinute: startMinute });
    coveredThrough = Math.max(coveredThrough, endMinute);
  }
  if (coveredThrough < 1440)
    gaps.push({ startMinute: coveredThrough, endMinute: 1440 });
  return gaps;
};

export const shiftOverlaps = (shift: Occurrence, entries: Occurrence[]) =>
  entries.some(
    (other) =>
      other.id !== shift.id &&
      other.date === shift.date &&
      other.effectiveId === shift.effectiveId &&
      other.available &&
      shift.available &&
      other.startMinute < shift.endMinute &&
      shift.startMinute < other.endMinute,
  );
