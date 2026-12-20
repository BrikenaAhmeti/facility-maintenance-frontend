import { useTranslation } from "react-i18next";
import { z } from "zod";
import { Button } from "@/components/atoms/button";
import { ConfirmDialog } from "@/components/molecules/confirm-dialog";
import { FormDialog } from "@/components/molecules/form-dialog";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { useScheduleAction } from "@/features/scheduling/api/use-schedule";
import {
  clockMinute,
  shiftTime,
  type Occurrence,
  type Schedule,
} from "@/features/scheduling/schedule-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

type City = { code: string; name: string };
type RotaPeople = {
  schedule: Schedule;
  nameFor: (id: string) => string;
  onClose: () => void;
};
const validStart = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const validEnd = /^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/;

export const ShiftDialog = ({
  schedule,
  nameFor,
  onClose,
  cities,
  city,
  shift,
}: RotaPeople & { cities: City[]; city: string; shift?: Occurrence }) => {
  const { t } = useTranslation("rota");
  const save = useScheduleAction();
  const { field, values, setValue, validate } = useFormValidation(
    z
      .object({
        cityCode: z.string().min(1, t("chooseCity")),
        technicianId: z.uuid(t("chooseTechnician")),
        weekday: z.coerce.number().int().min(1).max(7),
        startsAt: z.string().regex(validStart, t("invalidTime")),
        endsAt: z.string().regex(validEnd, t("invalidTime")),
      })
      .refine(
        ({ startsAt, endsAt }) => clockMinute(startsAt) < clockMinute(endsAt),
        {
          path: ["endsAt"],
          message: t("invalidWindow"),
        },
      ),
    {
      cityCode: shift?.cityCode ?? city,
      technicianId: shift?.technicianId ?? "",
      weekday: String(shift?.weekday ?? 1),
      startsAt: shiftTime(
        shift?.startMinute ?? schedule.templates[0].startMinute,
      ),
      endsAt: shiftTime(shift?.endMinute ?? schedule.templates[0].endMinute),
    },
  );
  const options = schedule.technicians.filter(({ cityCodes }) =>
    cityCodes.includes(values.cityCode),
  );
  return (
    <FormDialog
      title={t(shift ? "editShift" : "addShift")}
      submitLabel={t("save")}
      pending={save.isPending}
      onClose={onClose}
      onSubmit={() => {
        const result = validate();
        if (!result.success) return;
        const { startsAt, endsAt, ...body } = result.data;
        save.mutate(
          {
            type: "saveShift",
            id: shift?.id,
            body: {
              ...body,
              startMinute: clockMinute(startsAt),
              endMinute: clockMinute(endsAt),
            },
          },
          { onSuccess: onClose },
        );
      }}
    >
      <fieldset disabled={save.isPending} className="grid gap-3">
        <SelectField
          {...field("cityCode")}
          label={t("city")}
          onChange={(event) => {
            setValue("cityCode", event.currentTarget.value);
            setValue("technicianId", "");
          }}
        >
          <option value="">{t("chooseCity")}</option>
          {cities.map(({ code, name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </SelectField>
        <SelectField {...field("technicianId")} label={t("technician")}>
          <option value="">{t("chooseTechnician")}</option>
          {options.map(({ userId }) => (
            <option key={userId} value={userId}>
              {nameFor(userId)}
            </option>
          ))}
        </SelectField>
        <SelectField {...field("weekday")} label={t("weekday")}>
          {[1, 2, 3, 4, 5, 6, 7].map((day) => (
            <option value={day} key={day}>
              {t(`days.${day as 1 | 2 | 3 | 4 | 5 | 6 | 7}`)}
            </option>
          ))}
        </SelectField>
        <div
          aria-label={t("shiftTimes")}
          role="group"
          className="flex flex-wrap gap-2"
        >
          {schedule.templates.map(({ startMinute, endMinute }) => (
            <Button
              key={startMinute}
              size="sm"
              variant="secondary"
              onClick={() => {
                setValue("startsAt", shiftTime(startMinute));
                setValue("endsAt", shiftTime(endMinute));
              }}
            >
              {t("range", {
                start: shiftTime(startMinute),
                end: shiftTime(endMinute),
              })}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FormField {...field("startsAt")} label={t("startsAt")} />
          <FormField {...field("endsAt")} label={t("endsAt")} />
        </div>
        {save.error && (
          <p role="alert" className="text-sm text-red-700">
            {t(
              save.error instanceof ApiError &&
                save.error.code === "SHIFT_OVERLAP"
                ? "overlap"
                : "saveFailed",
            )}
          </p>
        )}
      </fieldset>
    </FormDialog>
  );
};

export const AbsenceDialog = ({ schedule, nameFor, onClose }: RotaPeople) => {
  const { t } = useTranslation("rota");
  const save = useScheduleAction();
  const { field, validate } = useFormValidation(
    z.object({
      technicianId: z.uuid(t("chooseTechnician")),
      date: z.iso.date(t("chooseDate")),
    }),
    { date: schedule.weekStart, technicianId: "" },
  );
  return (
    <FormDialog
      title={t("addAbsence")}
      submitLabel={t("save")}
      pending={save.isPending}
      onClose={onClose}
      onSubmit={() => {
        const result = validate();
        if (result.success)
          save.mutate(
            { type: "absence", body: result.data, absent: true },
            { onSuccess: onClose },
          );
      }}
    >
      <fieldset disabled={save.isPending} className="grid gap-3">
        <SelectField {...field("technicianId")} label={t("technician")}>
          <option value="">{t("chooseTechnician")}</option>
          {schedule.technicians.map(({ userId }) => (
            <option key={userId} value={userId}>
              {nameFor(userId)}
            </option>
          ))}
        </SelectField>
        <FormField {...field("date")} label={t("date")} type="date" />
        {save.error && (
          <p role="alert" className="text-sm text-red-700">
            {t("saveFailed")}
          </p>
        )}
      </fieldset>
    </FormDialog>
  );
};

export const SubstituteDialog = ({
  schedule,
  nameFor,
  onClose,
  shift,
}: RotaPeople & { shift: Occurrence }) => {
  const { t } = useTranslation("rota");
  const save = useScheduleAction();
  const replacements = schedule.technicians.filter(
    ({ userId, cityCodes }) =>
      userId !== shift.technicianId && cityCodes.includes(shift.cityCode),
  );
  const { field, validate } = useFormValidation(
    z.object({ technicianId: z.uuid(t("chooseTechnician")) }),
    { technicianId: shift.replacementId ?? "" },
  );
  return (
    <FormDialog
      title={t("substitute")}
      submitLabel={t("save")}
      pending={save.isPending}
      onClose={onClose}
      onSubmit={() => {
        const result = validate();
        if (result.success)
          save.mutate(
            {
              type: "substitute",
              id: shift.id,
              date: shift.date,
              technicianId: result.data.technicianId,
            },
            { onSuccess: onClose },
          );
      }}
    >
      <fieldset disabled={save.isPending} className="grid gap-3">
        <p className="text-sm">{t("substituteDate", { date: shift.date })}</p>
        <SelectField {...field("technicianId")} label={t("replacement")}>
          <option value="">{t("chooseTechnician")}</option>
          {replacements.map(({ userId }) => (
            <option key={userId} value={userId}>
              {nameFor(userId)}
            </option>
          ))}
        </SelectField>
        {shift.replacementId && (
          <Button
            variant="secondary"
            onClick={() =>
              save.mutate(
                { type: "substitute", id: shift.id, date: shift.date },
                { onSuccess: onClose },
              )
            }
          >
            {t("clearReplacement")}
          </Button>
        )}
        {save.error && (
          <p role="alert" className="text-sm text-red-700">
            {t(
              save.error instanceof ApiError &&
                save.error.code === "SHIFT_OVERLAP"
                ? "overlap"
                : save.error instanceof ApiError &&
                    save.error.code === "SHIFT_SUBSTITUTE_UNAVAILABLE"
                  ? "replacementUnavailable"
                  : "saveFailed",
            )}
          </p>
        )}
      </fieldset>
    </FormDialog>
  );
};

export const RemoveShiftDialog = ({
  shift,
  onClose,
}: {
  shift: Occurrence;
  onClose: () => void;
}) => {
  const { t } = useTranslation("rota");
  const save = useScheduleAction();
  return (
    <ConfirmDialog
      open
      title={t("removeShift")}
      description={t("removeRepeating")}
      confirmLabel={t("removeShift")}
      destructive
      pending={save.isPending}
      error={save.error ? t("saveFailed") : undefined}
      onCancel={onClose}
      onConfirm={() =>
        save.mutate(
          { type: "removeShift", id: shift.id },
          { onSuccess: onClose },
        )
      }
    />
  );
};
