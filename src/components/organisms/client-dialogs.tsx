import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { ConfirmDialog } from "@/components/molecules/confirm-dialog";
import { FormDialog } from "@/components/molecules/form-dialog";
import { FormField } from "@/components/molecules/form-field";
import { InvitationFields } from "@/components/molecules/invitation-fields";
import { SelectField } from "@/components/molecules/select-field";
import { TextareaField } from "@/components/molecules/textarea-field";
import { invitationDefaults } from "@/features/auth/auth-schemas";
import { useClientAction } from "@/features/clients/api/use-clients";
import {
  clientBillingDefaults,
  clientFormSchema,
  clientFormValues,
} from "@/features/clients/client-forms";
import type { Client, CreatedClient } from "@/features/clients/client-model";
import {
  billingPeriod,
  clientTypes,
  maintenanceModes,
} from "@/features/registration/registration-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

export const ClientFormDialog = ({
  client,
  onClose,
  onCreated,
}: {
  client?: Client;
  onClose: () => void;
  onCreated?: (client: CreatedClient) => void;
}) => {
  const { t, i18n } = useTranslation("management");
  const { t: registration } = useTranslation("registration");
  const { t: auth } = useTranslation("auth");
  const { t: billing } = useTranslation("billing");
  const save = useClientAction();
  const showToast = useToast();
  const { field, validate, values } = useFormValidation(
    clientFormSchema(t, registration, auth, billing, client),
    {
      ...clientFormValues(client),
      ...clientBillingDefaults,
      ...invitationDefaults(i18n.resolvedLanguage),
    },
  );
  const errorCode =
    save.error instanceof ApiError ? save.error.code : undefined;
  const emailInUse = errorCode === "EMAIL_IN_USE";
  const createError =
    errorCode === "CLIENT_GRANT_EXPIRED"
      ? billing("errors.grant")
      : errorCode?.startsWith("QUOTE_") ||
          errorCode === "REGISTRATION_QUOTE_NOT_PAYABLE"
        ? billing("errors.quote")
        : t("errors.createClient");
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
              message:
                saved.status === "awaiting_payment"
                  ? billing("pendingClientCreated")
                  : t(client ? "clients.saved" : "clients.created"),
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
                  emailInUse && values.email.trim().toLowerCase() === attempted
                    ? t("errors.emailInUse")
                    : undefined
                }
              />
            </fieldset>
            <SelectField
              {...field("paymentSetup")}
              label={billing("paymentSetup")}
            >
              <option value="quote">{billing("payableQuote")}</option>
              <option value="grant">{billing("accessGrant")}</option>
            </SelectField>
            {values.paymentSetup === "quote" ? (
              <>
                <FormField
                  {...field("quoteId")}
                  label={billing("quoteId")}
                  required
                />
                <SelectField
                  {...field("billingPeriod")}
                  label={billing("billingPeriod")}
                >
                  {billingPeriod.options.map((period) => (
                    <option key={period} value={period}>
                      {billing(period)}
                    </option>
                  ))}
                </SelectField>
              </>
            ) : (
              <>
                <FormField
                  {...field("validThrough")}
                  type="date"
                  label={billing("validThrough")}
                  required
                />
                <TextareaField
                  {...field("grantReason")}
                  label={billing("grantReason")}
                  required
                />
              </>
            )}
          </>
        )}
        {save.error && !emailInUse ? (
          <p role="alert" className="text-sm text-red-700">
            {client ? t("errors.saveClient") : createError}
          </p>
        ) : null}
      </fieldset>
    </FormDialog>
  );
};

export type ClientChange =
  | { type: "mode"; maintenanceMode: Client["maintenanceMode"] }
  | { type: "status"; status: Client["status"] };

export const ClientChangeDialog = ({
  client,
  change,
  onClose,
}: {
  client: Client;
  change: ClientChange;
  onClose: () => void;
}) => {
  const { t } = useTranslation("management");
  const { t: registration } = useTranslation("registration");
  const { t: billing } = useTranslation("billing");
  const showToast = useToast();
  const save = useClientAction();
  const mode = change.type === "mode";
  const suspend = change.type === "status" && change.status === "suspended";
  const title = mode
    ? t("clients.modeTitle")
    : billing(suspend ? "applyHold" : "releaseHold");
  const description = mode
    ? t("clients.modeDescription", {
        name: client.name,
        mode: registration(`maintenanceModes.${change.maintenanceMode}.label`),
      })
    : billing(suspend ? "applyHoldQuestion" : "releaseHoldQuestion", {
        name: client.name,
      });

  return (
    <ConfirmDialog
      open
      title={title}
      description={
        mode || suspend || !client.billingSuspendedAt ? (
          description
        ) : (
          <>
            {description} {billing("otherHold")}
          </>
        )
      }
      confirmLabel={mode ? t("clients.changeMode") : title}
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
              message: mode
                ? t("clients.modeChanged")
                : billing(suspend ? "holdApplied" : "holdReleased"),
              tone: "success",
            });
          },
        });
      }}
    />
  );
};
