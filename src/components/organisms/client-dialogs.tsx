import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { ConfirmDialog } from "@/components/molecules/confirm-dialog";
import { FormDialog } from "@/components/molecules/form-dialog";
import { FormField } from "@/components/molecules/form-field";
import { InvitationFields } from "@/components/molecules/invitation-fields";
import { SelectField } from "@/components/molecules/select-field";
import { invitationDefaults } from "@/features/auth/auth-schemas";
import { useClientAction } from "@/features/clients/api/use-clients";
import {
  clientFormSchema,
  clientFormValues,
} from "@/features/clients/client-forms";
import type { Client } from "@/features/clients/client-model";
import {
  clientTypes,
  maintenanceModes,
} from "@/features/registration/registration-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

export function ClientFormDialog({
  client,
  onClose,
  onCreated,
}: {
  client?: Client;
  onClose: () => void;
  onCreated?: (client: Client) => void;
}) {
  const { t, i18n } = useTranslation("management");
  const { t: registration } = useTranslation("registration");
  const { t: auth } = useTranslation("auth");
  const save = useClientAction();
  const showToast = useToast();
  const { field, validate, values } = useFormValidation(
    clientFormSchema(t, registration, auth, client),
    {
      ...clientFormValues(client),
      ...invitationDefaults(i18n.resolvedLanguage),
    },
  );
  const emailInUse =
    save.error instanceof ApiError && save.error.code === "EMAIL_IN_USE";
  const attempted =
    save.variables?.type === "create"
      ? save.variables.body.admin.email
      : undefined;

  return (
    <FormDialog
      title={t(client ? "clients.edit" : "clients.create")}
      submitLabel={t(client ? "actions.save" : "clients.create")}
      pending={save.isPending}
      onClose={onClose}
      onSubmit={() => {
        const result = validate();
        if (!result.success) return;
        save.mutate(result.data, {
          onSuccess: (saved) => {
            onClose();
            if (!client) onCreated?.(saved);
            showToast({
              message: t(client ? "clients.saved" : "clients.created"),
              tone: "success",
            });
          },
        });
      }}
    >
        <fieldset className="grid gap-4" disabled={save.isPending}>
          <FormField {...field("name")} label={t("fields.name")} required />
          <SelectField
            {...field("type")}
            label={registration("clientType")}
            required
          >
            <option value="" disabled>
              {t("clients.chooseType")}
            </option>
            {clientTypes.map((type) => (
              <option key={type} value={type}>
                {registration(`clientTypes.${type}.label`)}
              </option>
            ))}
          </SelectField>
          {values.type === "business" ? (
            <FormField
              {...field("businessNumber")}
              label={registration("companyNumber")}
              required
            />
          ) : null}
          {values.type === "building" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                {...field("buildingName")}
                label={registration("buildingName")}
                required
              />
              <FormField
                {...field("unitCount")}
                label={registration("unitCount")}
                inputMode="numeric"
                required
              />
            </div>
          ) : null}
          {!client && (
            <>
              <SelectField
                {...field("maintenanceMode")}
                label={registration("maintenanceMode")}
                required
              >
                {maintenanceModes.map((mode) => (
                  <option key={mode} value={mode}>
                    {registration(`maintenanceModes.${mode}.label`)}
                  </option>
                ))}
              </SelectField>
              <fieldset className="grid gap-4 border-t border-slate-200 pt-3">
                <legend className="pr-3 text-sm font-semibold">
                  {t("clients.admin")}
                </legend>
                <InvitationFields
                  field={field}
                  emailError={
                    emailInUse &&
                    values.email.trim().toLowerCase() === attempted
                      ? t("errors.emailInUse")
                      : undefined
                  }
                />
              </fieldset>
            </>
          )}
          {save.error && !emailInUse ? (
            <p role="alert" className="text-sm text-red-700">
              {t(client ? "errors.saveClient" : "errors.createClient")}
            </p>
          ) : null}
        </fieldset>
    </FormDialog>
  );
}

export type ClientChange =
  | { type: "mode"; maintenanceMode: Client["maintenanceMode"] }
  | { type: "status"; status: Client["status"] };

export function ClientChangeDialog({
  client,
  change,
  onClose,
}: {
  client: Client;
  change: ClientChange;
  onClose: () => void;
}) {
  const { t } = useTranslation("management");
  const { t: registration } = useTranslation("registration");
  const showToast = useToast();
  const save = useClientAction();
  const mode = change.type === "mode";
  const suspend = change.type === "status" && change.status === "suspended";
  const title = t(
    mode
      ? "clients.modeTitle"
      : suspend
        ? "clients.suspendTitle"
        : "clients.reactivateTitle",
  );
  const description = mode
    ? t("clients.modeDescription", {
        name: client.name,
        mode: registration(`maintenanceModes.${change.maintenanceMode}.label`),
      })
    : t(
        suspend
          ? "clients.suspendDescription"
          : "clients.reactivateDescription",
        { name: client.name },
      );

  return (
    <ConfirmDialog
      open
      title={title}
      description={description}
      confirmLabel={t(
        mode
          ? "clients.changeMode"
          : suspend
            ? "clients.suspend"
            : "clients.reactivate",
      )}
      destructive={suspend}
      pending={save.isPending}
      error={
        save.error
          ? t(mode ? "errors.changeMode" : "errors.changeStatus")
          : undefined
      }
      onCancel={onClose}
      onConfirm={() => {
        if (save.isPending) return;
        const action = mode
          ? ({
              type: "mode",
              id: client.id,
              body: { maintenanceMode: change.maintenanceMode },
            } as const)
          : ({
              type: "status",
              id: client.id,
              body: { status: change.status },
            } as const);
        save.mutate(action, {
          onSuccess: () => {
            onClose();
            showToast({
              message: t(
                mode
                  ? "clients.modeChanged"
                  : suspend
                    ? "clients.suspended"
                    : "clients.reactivated",
              ),
              tone: "success",
            });
          },
        });
      }}
    />
  );
}
