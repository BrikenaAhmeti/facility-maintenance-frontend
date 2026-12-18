import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { LoadError } from "@/components/molecules/load-error";
import { SelectField } from "@/components/molecules/select-field";
import { residentForm } from "@/features/layout/layout-forms";
import {
  useClientUsers,
  useUserUnitAction,
} from "@/features/people/api/use-people";
import { useFormValidation } from "@/lib/use-form-validation";

export const UnitResidents = ({
  clientId,
  unitId,
  disabled,
}: {
  clientId: string;
  unitId: string;
  disabled: boolean;
}) => {
  const { t } = useTranslation("layout");
  const headingId = useId();
  const users = useClientUsers(clientId);
  const mutation = useUserUnitAction(clientId);
  const pending = disabled || mutation.isPending;
  const matchesUnit = (id: string) => id.toLowerCase() === unitId.toLowerCase();
  const residents =
    users.data?.filter(({ unitIds }) => unitIds.some(matchesUnit)) ?? [];
  const available =
    users.data?.filter(({ unitIds }) => !unitIds.some(matchesUnit)) ?? [];
  const { field, validate, reset } = useFormValidation(
    residentForm(
      t,
      available.map(({ userId }) => userId),
    ),
    { userId: "" },
  );

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-3 border-t border-slate-200 pt-4"
    >
      <h3 id={headingId} className="font-semibold">
        {t("residents.title")}
      </h3>
      {users.isPending ? (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Spinner /> {t("residents.loading")}
        </p>
      ) : users.isError ? (
        <LoadError
          message={t("residents.loadError")}
          onRetry={() => void users.refetch()}
        />
      ) : (
        <>
          {residents.length > 0 ? (
            <ul role="list" className="divide-y divide-slate-100">
              {residents.map((person) => (
                <li
                  key={person.userId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0 wrap-anywhere">
                    <p className="text-sm font-medium">{person.fullName}</p>
                    <p className="text-sm text-slate-600">{person.email}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={pending}
                    aria-label={t("residents.removeUser", {
                      name: person.fullName,
                    })}
                    onClick={() =>
                      mutation.mutate({
                        userId: person.userId,
                        unitIds: person.unitIds.filter(
                          (id) => !matchesUnit(id),
                        ),
                      })
                    }
                  >
                    {t("residents.remove")}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-600">{t("residents.empty")}</p>
          )}
          {available.length > 0 && (
            <form
              noValidate
              className="grid gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (pending) return;
                const result = validate();
                if (!result.success) return;
                const person = available.find(
                  ({ userId }) => userId === result.data.userId,
                );
                if (!person) return;
                mutation.mutate(
                  {
                    userId: person.userId,
                    unitIds: [...person.unitIds, unitId],
                  },
                  { onSuccess: () => reset({ userId: "" }) },
                );
              }}
            >
              <SelectField
                {...field("userId")}
                label={t("residents.user")}
                disabled={pending}
                required
              >
                <option value="" disabled>
                  {t("residents.chooseUser")}
                </option>
                {available.map(({ userId, fullName, email }) => (
                  <option key={userId} value={userId}>
                    {t("residents.userOption", { name: fullName, email })}
                  </option>
                ))}
              </SelectField>
              <Button
                size="sm"
                type="submit"
                disabled={pending}
                className="justify-self-start"
              >
                {t("residents.add")}
              </Button>
            </form>
          )}
          {mutation.error && (
            <p role="alert" className="text-sm text-red-700">
              {t("residents.saveError")}
            </p>
          )}
        </>
      )}
    </section>
  );
};
