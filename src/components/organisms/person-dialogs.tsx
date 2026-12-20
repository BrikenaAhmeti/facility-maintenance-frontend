import { useState } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { useToast } from "@/app/toast-context";
import { Spinner } from "@/components/atoms/spinner";
import { ConfirmDialog } from "@/components/molecules/confirm-dialog";
import { FormDialog } from "@/components/molecules/form-dialog";
import { InvitationFields } from "@/components/molecules/invitation-fields";
import { LoadError } from "@/components/molecules/load-error";
import { SelectField } from "@/components/molecules/select-field";
import { TeamDetailsFields } from "@/components/molecules/team-details-fields";
import {
  invitationDefaults,
  invitationRecipientSchema,
} from "@/features/auth/auth-schemas";
import {
  useInvitationMode,
  usePersonAction,
} from "@/features/people/api/use-people";
import {
  emptyTeamDetails,
  teamDetailChanges,
  teamDetailsSchema,
  teamRoles,
  type Person,
  type PersonRole,
  type TeamOptions,
} from "@/features/people/people-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

export const InvitePersonDialog = ({
  teamRole,
  options: teamOptions,
  onClose,
  onInvited,
}: {
  teamRole?: (typeof teamRoles)[number];
  options: TeamOptions;
  onClose: () => void;
  onInvited: (role: PersonRole) => void;
}) => {
  const { t, i18n } = useTranslation("management");
  const { t: auth } = useTranslation("auth");
  const showToast = useToast();
  const mode = useInvitationMode(!teamRole);
  const invite = usePersonAction();
  const [details, setDetails] = useState(emptyTeamDetails);
  const [detailsInvalid, setDetailsInvalid] = useState(false);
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
  const includesTeamDetails =
    Boolean(teamRole) || values.role === "client_technician";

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
        const team = teamDetailsSchema.safeParse(details);
        if (includesTeamDetails && !team.success) {
          setDetailsInvalid(true);
          return;
        }
        invite.mutate(
          {
            type: "invite",
            body: {
              ...result.data,
              ...(includesTeamDetails &&
                team.success &&
                teamDetailChanges(team.data)),
            },
          },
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
          {includesTeamDetails && (
            <TeamDetailsFields
              details={details}
              options={teamOptions}
              onChange={(value) => {
                setDetails(value);
                setDetailsInvalid(false);
              }}
            />
          )}
          {detailsInvalid && (
            <p role="alert" className="text-sm text-red-700">
              {t("errors.teamDetails")}
            </p>
          )}
          {error && !emailInUse ? (
            <p role="alert" className="text-sm text-red-700">
              {t(
                error instanceof ApiError &&
                  error.code === "CLIENT_TECHNICIAN_LIMIT_REACHED"
                  ? "errors.technicianLimit"
                  : error instanceof ApiError &&
                      error.code === "CLIENT_TECHNICIAN_PLAN_REQUIRED"
                    ? "errors.technicianPlan"
                    : error instanceof ApiError && error.statusCode === 403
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

export const TeamDetailsDialog = ({
  person,
  options,
  onClose,
}: {
  person: Person;
  options: TeamOptions;
  onClose: () => void;
}) => {
  const { t } = useTranslation("management");
  const showToast = useToast();
  const save = usePersonAction();
  const [details, setDetails] = useState({
    cityCodes: person.cityCodes,
    skills: person.skills,
    allSkills: person.allSkills,
  });
  const [invalid, setInvalid] = useState(false);

  return (
    <FormDialog
      title={t("people.detailsFor", { name: person.fullName })}
      submitLabel={t("actions.save")}
      pending={save.isPending}
      onClose={onClose}
      onSubmit={() => {
        const result = teamDetailsSchema.safeParse(details);
        if (!result.success) {
          setInvalid(true);
          return;
        }
        const body = teamDetailChanges(result.data, person);
        if (!Object.keys(body).length) {
          onClose();
          return;
        }
        save.mutate(
          { type: "teamDetails", id: person.userId, body },
          {
            onSuccess: () => {
              onClose();
              showToast({ message: t("people.detailsSaved"), tone: "success" });
            },
          },
        );
      }}
    >
      <fieldset disabled={save.isPending} className="grid gap-2">
        <TeamDetailsFields
          details={details}
          options={options}
          onChange={(value) => {
            setDetails(value);
            setInvalid(false);
          }}
        />
        {invalid || save.error ? (
          <p role="alert" className="text-sm text-red-700">
            {t("errors.teamDetails")}
          </p>
        ) : null}
      </fieldset>
    </FormDialog>
  );
};

export const SupervisorDialog = ({
  person,
  onClose,
}: {
  person: Person;
  onClose: () => void;
}) => {
  const { t } = useTranslation("management");
  const showToast = useToast();
  const save = usePersonAction();
  const granted = !person.manageMaintenance;
  const title = t(
    granted ? "people.grantSupervisor" : "people.revokeSupervisor",
  );
  return (
    <ConfirmDialog
      open
      title={title}
      description={t(
        granted
          ? "people.grantSupervisorDescription"
          : "people.revokeSupervisorDescription",
        { name: person.fullName },
      )}
      confirmLabel={title}
      pending={save.isPending}
      error={save.error ? t("errors.supervisor") : undefined}
      onCancel={onClose}
      onConfirm={() =>
        save.mutate(
          { type: "supervisor", id: person.userId, granted },
          {
            onSuccess: () => {
              onClose();
              showToast({
                message: t("people.supervisorSaved"),
                tone: "success",
              });
            },
          },
        )
      }
    />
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
