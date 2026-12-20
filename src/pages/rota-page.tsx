import { Link, Navigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { LoadError } from "@/components/molecules/load-error";
import { SelectField } from "@/components/molecules/select-field";
import { StatusBadge } from "@/components/molecules/status-badge";
import {
  AbsenceDialog,
  RemoveShiftDialog,
  ShiftDialog,
  SubstituteDialog,
} from "@/components/organisms/rota-dialogs";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { useAuth } from "@/features/auth/auth-context";
import { canSchedule, roleHomes } from "@/features/auth/roles";
import { useTechnicianDirectory } from "@/features/people/api/use-people";
import { useCities } from "@/features/plans/api/use-plans";
import { catalogLabel } from "@/features/plans/plan-model";
import {
  useSchedule,
  useScheduleAction,
} from "@/features/scheduling/api/use-schedule";
import {
  addScheduleDays,
  availability,
  shiftOverlaps,
  shiftTime,
  type Occurrence,
} from "@/features/scheduling/schedule-model";

type RotaDialog =
  | { type: "new" | "absence" }
  | { type: "edit" | "substitute" | "remove"; shift: Occurrence };
const dispatchRoles = ["our_technician"] as const;
const selfRoles = ["client_technician"] as const;

const WeeklyRota = ({ user }: { user: CurrentUser }) => {
  const { t, i18n } = useTranslation("rota");
  const { week } = useSearch({ from: "/dashboard-layout/rota" });
  const rota = useSchedule(week, user.orgId);
  const directory = useTechnicianDirectory(
    user.orgId ? selfRoles : dispatchRoles,
  );
  const cityCatalog = useCities();
  const actions = useScheduleAction();
  const [selectedCity, setSelectedCity] = useState("");
  const [dialog, setDialog] = useState<RotaDialog | null>(null);
  const close = () => setDialog(null);
  const dateLabel = (date: string, weekday = false) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage, {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
      ...(weekday && { weekday: "short" }),
    }).format(new Date(date + "T00:00:00Z"));

  if (rota.isError)
    return (
      <LoadError
        message={t("loadFailed")}
        onRetry={() => void rota.refetch()}
      />
    );
  if (rota.isPending)
    return (
      <p role="status" className="flex items-center gap-2">
        <Spinner />
        {t("loading")}
      </p>
    );
  const schedule = rota.data;
  const codes = [
    ...new Set([
      ...schedule.technicians.flatMap(({ cityCodes }) => cityCodes),
      ...schedule.occurrences.map(({ cityCode }) => cityCode),
    ]),
  ];
  const cities = codes
    .map((code) => {
      const entry = cityCatalog.data?.find((item) => item.code === code);
      return {
        code,
        name: entry ? catalogLabel(entry, i18n.resolvedLanguage) : code,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, i18n.resolvedLanguage));
  const city = cities.some(({ code }) => code === selectedCity)
    ? selectedCity
    : (cities[0]?.code ?? "");
  const nameFor = (id: string) =>
    directory.data?.find(({ userId }) => userId === id)?.fullName ??
    t("unknownTechnician");
  const range = (start: number, end: number) =>
    t("range", { start: shiftTime(start), end: shiftTime(end) });
  const dialogProps = { schedule, nameFor, onClose: close };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
          <p className="text-sm text-slate-600">
            {t("localTime", { timeZone: schedule.timeZone })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={!schedule.technicians.length}
            onClick={() => setDialog({ type: "absence" })}
          >
            {t("addAbsence")}
          </Button>
          <Button
            disabled={!cities.length}
            onClick={() => setDialog({ type: "new" })}
          >
            {t("addShift")}
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            className="rounded-md border border-brand-border px-3 py-2 font-medium focus-visible:outline-2"
            to="/rota"
            search={{ week: addScheduleDays(schedule.weekStart, -7) }}
          >
            {t("previousWeek")}
          </Link>
          <p aria-live="polite" className="font-semibold">
            {t("range", {
              start: dateLabel(schedule.weekStart),
              end: dateLabel(addScheduleDays(schedule.weekStart, 6)),
            })}
          </p>
          <Link
            className="rounded-md border border-brand-border px-3 py-2 font-medium focus-visible:outline-2"
            to="/rota"
            search={{ week: addScheduleDays(schedule.weekStart, 7) }}
          >
            {t("nextWeek")}
          </Link>
        </div>
        {cities.length > 0 && (
          <SelectField
            name="city"
            label={t("city")}
            value={city}
            onChange={(event) => setSelectedCity(event.currentTarget.value)}
          >
            {cities.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </SelectField>
        )}
      </div>
      {schedule.orgId && (
        <label className="flex items-start gap-2 text-sm font-medium">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={schedule.notifyAllQualified}
            disabled={actions.isPending}
            onChange={(event) =>
              actions.mutate({
                type: "notify",
                enabled: event.currentTarget.checked,
              })
            }
          />
          {t("notifyAll")}
        </label>
      )}
      {actions.error && (
        <p role="alert" className="text-sm text-red-700">
          {t("saveFailed")}
        </p>
      )}
      {!city ? (
        <p className="text-sm">{t("noCities")}</p>
      ) : (
        <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7">
          {Array.from({ length: 7 }, (_, day) => {
            const date = addScheduleDays(schedule.weekStart, day);
            const entries = schedule.occurrences.filter(
              (shift) => shift.date === date && shift.cityCode === city,
            );
            const gaps = availability(entries);
            return (
              <section
                key={date}
                className="min-w-0 space-y-3 rounded-lg border border-brand-border bg-brand-surface p-3"
              >
                <h2 className="text-base font-semibold">
                  {dateLabel(date, true)}
                </h2>
                {gaps.length > 0 && (
                  <div className="space-y-1 text-sm text-red-800">
                    <p className="font-semibold">{t("coverageGap")}</p>
                    <p>
                      {gaps
                        .map(({ startMinute, endMinute }) =>
                          range(startMinute, endMinute),
                        )
                        .join(", ")}
                    </p>
                  </div>
                )}
                {entries.map((shift) => (
                  <article
                    key={shift.id}
                    className="space-y-2 rounded-md border border-brand-border p-2 text-sm"
                  >
                    <p className="font-semibold">
                      {range(shift.startMinute, shift.endMinute)}
                    </p>
                    <p>{nameFor(shift.effectiveId)}</p>
                    {!shift.available && (
                      <StatusBadge tone="warning">{t("uncovered")}</StatusBadge>
                    )}
                    {shift.replacementId && (
                      <p>
                        {t("replacing", { name: nameFor(shift.technicianId) })}
                      </p>
                    )}
                    {shiftOverlaps(shift, schedule.occurrences) && (
                      <StatusBadge tone="danger">{t("overlap")}</StatusBadge>
                    )}
                    <div className="flex flex-wrap gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setDialog({ type: "substitute", shift })}
                      >
                        {t("substitute")}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setDialog({ type: "edit", shift })}
                      >
                        {t("editShift")}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setDialog({ type: "remove", shift })}
                      >
                        {t("removeShift")}
                      </Button>
                    </div>
                  </article>
                ))}
              </section>
            );
          })}
        </div>
      )}
      {schedule.absences.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">{t("absences")}</h2>
          <ul className="space-y-2">
            {schedule.absences.map((absence) => (
              <li
                key={absence.technicianId + absence.date}
                className="flex flex-wrap items-center gap-2 text-sm"
              >
                <span>
                  {t("absenceLine", {
                    name: nameFor(absence.technicianId),
                    date: dateLabel(absence.date),
                  })}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={actions.isPending}
                  onClick={() =>
                    actions.mutate({
                      type: "absence",
                      body: absence,
                      absent: false,
                    })
                  }
                >
                  {t("removeAbsence")}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(dialog?.type === "new" || dialog?.type === "edit") && (
        <ShiftDialog
          {...dialogProps}
          cities={cities}
          city={city}
          shift={dialog.type === "edit" ? dialog.shift : undefined}
        />
      )}
      {dialog?.type === "absence" && <AbsenceDialog {...dialogProps} />}
      {dialog?.type === "substitute" && (
        <SubstituteDialog {...dialogProps} shift={dialog.shift} />
      )}
      {dialog?.type === "remove" && (
        <RemoveShiftDialog shift={dialog.shift} onClose={close} />
      )}
    </section>
  );
};

export const RotaPage = () => {
  const { user } = useAuth();
  return user && canSchedule(user) ? (
    <WeeklyRota user={user} />
  ) : (
    <Navigate to={user ? roleHomes[user.role] : "/login"} replace />
  );
};
