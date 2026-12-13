import { useId } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { useToast } from "@/app/toast-context";
import { Spinner } from "@/components/atoms/spinner";
import { ConfirmDialog } from "@/components/molecules/confirm-dialog";
import { FormDialog } from "@/components/molecules/form-dialog";
import { InvitationFields } from "@/components/molecules/invitation-fields";
import { LoadError } from "@/components/molecules/load-error";
import { SelectField } from "@/components/molecules/select-field";
import {
  invitationDefaults,
  invitationRecipientSchema,
} from "@/features/auth/auth-schemas";
import {
  useInvitationMode,
  usePersonAction,
} from "@/features/people/api/use-people";
import {
  teamRoles,
  type Person,
  type PersonRole,
} from "@/features/people/people-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

export const InvitePersonDialog = ({
  teamRole,
  onClose,
  onInvited,
}: {
  teamRole?: (typeof teamRoles)[number];
  onClose: () => void;
  onInvited: (role: PersonRole) => void;
}) => {
  const { t, i18n } = useTranslation("management");
  const { t: auth } = useTranslation("auth");
  const showToast = useToast();
  const mode = useInvitationMode(!teamRole);
  const invite = usePersonAction();
  const options: readonly PersonRole[] = teamRole
    ? teamRoles
    : mode.data === "self"
      ? ["client_user", "client_technician"]
      : ["client_user"];
  const { field, validate, values } = useFormValidation(
    invitationRecipientSchema(auth).extend({
      role: z.enum(options, t("validation.role")),
    }),
    {
      ...invitationDefaults(i18n.resolvedLanguage),
      role: teamRole ?? "client_user",
    },
  );
  const checkingMode = !teamRole && (mode.isPending || mode.isFetching);
  const modeFailed = !teamRole && mode.isError;
  const error = invite.error;
  const emailInUse = error instanceof ApiError && error.code === "EMAIL_IN_USE";
  const attempted =
    invite.variables?.type === "invite"
      ? invite.variables.body.email
      : undefined;

  return (
    <FormDialog
      title={t("people.invite")}
      submitLabel={t("people.sendInvite")}
      pending={invite.isPending}
      disabled={checkingMode || modeFailed}
      onClose={onClose}
      onSubmit={() => {
        const result = validate();
        if (!result.success) return;
        invite.mutate(
          { type: "invite", body: result.data },
          {
            onSuccess: () => {
              onInvited(result.data.role);
              onClose();
              showToast({ message: t("people.invited"), tone: "success" });
            },
          },
        );
      }}
    >
      {checkingMode && (
        <p role="status" className="mb-3 flex items-center gap-2 text-sm">
          <Spinner /> {t("people.checkingMode")}
        </p>
      )}
      {modeFailed ? (
        <LoadError
          message={t("errors.loadMode")}
          onRetry={() => void mode.refetch()}
        />
      ) : (
        <fieldset
          className="grid gap-4"
          disabled={checkingMode || invite.isPending}
        >
          <InvitationFields
            field={field}
            emailError={
              emailInUse && values.email.trim().toLowerCase() === attempted
                ? t("errors.emailInUse")
                : undefined
            }
          />
          <SelectField
            {...field("role")}
            label={t("fields.role")}
            value={
              options.some((role) => role === values.role) ? values.role : ""
            }
            required
          >
            <option value="" disabled>
              {t("people.chooseRole")}
            </option>
            {options.map((role) => (
              <option key={role} value={role}>
                {t(`roles.${role}`)}
              </option>
            ))}
          </SelectField>
          {error && !emailInUse ? (
            <p role="alert" className="text-sm text-red-700">
              {t(
                error instanceof ApiError && error.statusCode === 403
                  ? "errors.role"
                  : "errors.invite",
              )}
            </p>
          ) : null}
        </fieldset>
      )}
    </FormDialog>
  );
};

const skillsSchema = z.object({
  skills: z.string().transform((value) =>
    value
      .split("\n")
      .map((skill) => skill.trim())
      .filter(Boolean),
  ),
});

export const SkillsDialog = ({
  person,
  onClose,
}: {
  person: Person;
  onClose: () => void;
}) => {
  const { t } = useTranslation("management");
  const showToast = useToast();
  const inputId = useId();
  const save = usePersonAction();
  const initial = person.skills.join("\n");
  const { field, validate, values } = useFormValidation(skillsSchema, {
    skills: initial,
  });
  const { error: fieldError, ...skills } = field("skills");

  return (
    <FormDialog
      title={t("people.skillsFor", { name: person.fullName })}
      submitLabel={t("actions.save")}
      pending={save.isPending}
      onClose={onClose}
      onSubmit={() => {
        const result = validate();
        if (!result.success) return;
        if (values.skills === initial) {
          onClose();
          return;
        }
        save.mutate(
          { type: "skills", id: person.userId, skills: result.data.skills },
          {
            onSuccess: () => {
              onClose();
              showToast({ message: t("people.skillsSaved"), tone: "success" });
            },
          },
        );
      }}
    >
      <div className="grid gap-2">
        <label htmlFor={inputId} className="text-sm font-medium">
          {t("fields.skills")}
        </label>
        <textarea
          {...skills}
          id={inputId}
          rows={5}
          disabled={save.isPending}
          aria-describedby={inputId + "-instructions"}
          className="rounded-lg border border-slate-500 px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-blue-700"
        />
        <p id={inputId + "-instructions"} className="text-sm text-slate-600">
          {t("people.skillInstructions")}
        </p>
        {fieldError || save.error ? (
          <p role="alert" className="text-sm text-red-700">
            {fieldError ?? t("errors.skills")}
          </p>
        ) : null}
      </div>
    </FormDialog>
  );
};

export const DeactivatePersonDialog = ({
  person,
  onClose,
}: {
  person: Person;
  onClose: () => void;
}) => {
  const { t } = useTranslation("management");
  const showToast = useToast();
  const deactivate = usePersonAction();

  return (
    <ConfirmDialog
      open
      title={t("people.deactivateTitle")}
      description={t("people.deactivateDescription", { name: person.fullName })}
      confirmLabel={t("people.deactivate")}
      destructive
      pending={deactivate.isPending}
      error={deactivate.error ? t("errors.deactivate") : undefined}
      onCancel={onClose}
      onConfirm={() => {
        if (deactivate.isPending) return;
        deactivate.mutate(
          { type: "deactivate", id: person.userId },
          {
            onSuccess: () => {
              onClose();
              showToast({ message: t("people.deactivated"), tone: "success" });
            },
          },
        );
      }}
    />
  );
};
