import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { LoadError } from "@/components/molecules/load-error";
import { SelectField } from "@/components/molecules/select-field";
import { useRecordCashPermission } from "@/features/billing/api/use-billing";
import { billingErrorMessage } from "@/features/billing/billing-errors";
import { useTechnicianDirectory } from "@/features/people/api/use-people";
import { teamRoles } from "@/features/people/people-model";

export const CashPermissions = () => {
  const { t } = useTranslation("billing");
  const { t: common } = useTranslation("common");
  const staff = useTechnicianDirectory(teamRoles);
  const save = useRecordCashPermission();
  const showToast = useToast();
  const [userId, setUserId] = useState("");
  const eligible =
    staff.data?.filter(
      ({ orgId, role }) =>
        !orgId && (role === "dispatcher" || role === "our_technician"),
    ) ?? [];
  const valid = eligible.some((person) => person.userId === userId);
  const change = (granted: boolean) => {
    if (!valid || save.isPending) return;
    save.mutate(
      { userId, granted },
      {
        onSuccess: () =>
          showToast({
            message: t(granted ? "granted" : "revoked"),
            tone: "success",
          }),
      },
    );
  };

  return (
    <section className="space-y-3 rounded-lg border border-brand-border bg-brand-surface p-4">
      <h2 className="font-semibold">{t("cashAccess")}</h2>
      {staff.isError ? (
        <LoadError
          message={t("errors.load")}
          onRetry={() => void staff.refetch()}
        />
      ) : (
        <>
          <SelectField
            name="cashStaff"
            value={userId}
            onChange={(event) => {
              setUserId(event.currentTarget.value);
              save.reset();
            }}
            label={t("chooseStaff")}
            disabled={staff.isPending || save.isPending}
          >
            <option value="">
              {staff.isPending ? common("table.loading") : t("chooseStaff")}
            </option>
            {eligible.map(({ userId, fullName, email }) => (
              <option key={userId} value={userId}>
                {fullName} ({email})
              </option>
            ))}
          </SelectField>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={!valid || save.isPending}
              onClick={() => change(true)}
            >
              {t("grant")}
            </Button>
            <Button
              variant="secondary"
              disabled={!valid || save.isPending}
              onClick={() => change(false)}
            >
              {t("revoke")}
            </Button>
          </div>
          {save.error ? (
            <p role="alert" className="text-sm text-red-700">
              {billingErrorMessage(t, save.error, "errors.permission")}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
};
