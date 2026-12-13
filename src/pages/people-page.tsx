import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { PeopleTable } from "@/components/organisms/people-table";
import {
  DeactivatePersonDialog,
  InvitePersonDialog,
  SkillsDialog,
} from "@/components/organisms/person-dialogs";
import { usePersonAction } from "@/features/people/api/use-people";
import { teamRoles, type Person } from "@/features/people/people-model";
import { ApiError } from "@/lib/api-client";

type DialogSelection =
  { type: "invite" } | { type: "skills" | "deactivate"; person: Person };

const PeoplePage = ({ team }: { team: boolean }) => {
  const { t } = useTranslation("management");
  const showToast = useToast();
  const [role, setRole] = useState<(typeof teamRoles)[number]>("dispatcher");
  const [dialog, setDialog] = useState<DialogSelection | null>(null);
  const resend = usePersonAction();
  const title = t(team ? "people.team" : "people.users");
  const close = () => setDialog(null);

  const actions = (person: Person) => {
    const canManage =
      team ||
      person.role === "client_user" ||
      person.role === "client_technician";
    if (!canManage) return null;
    return (
      <div className="flex min-w-44 flex-wrap gap-2">
        {team ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setDialog({ type: "skills", person })}
          >
            {t("people.editSkills")}
          </Button>
        ) : person.status === "invited" ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={resend.isPending}
            loading={
              resend.isPending &&
              resend.variables?.type === "resend" &&
              resend.variables.id === person.userId
            }
            onClick={() =>
              resend.mutate(
                { type: "resend", id: person.userId },
                {
                  onSuccess: () =>
                    showToast({ message: t("people.resent"), tone: "success" }),
                  onError: (error) =>
                    showToast({
                      message: t(
                        error instanceof ApiError &&
                          error.code === "USER_NOT_INVITED"
                          ? "errors.notInvited"
                          : "errors.resend",
                      ),
                      tone: "error",
                    }),
                },
              )
            }
          >
            {t("people.resend")}
          </Button>
        ) : null}
        {person.status !== "deactivated" ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={resend.isPending}
            onClick={() => setDialog({ type: "deactivate", person })}
          >
            {t("people.deactivate")}
          </Button>
        ) : null}
      </div>
    );
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <Button onClick={() => setDialog({ type: "invite" })}>
          {t("people.invite")}
        </Button>
      </div>
      {team ? (
        <div
          role="group"
          aria-label={t("people.teamRole")}
          className="flex flex-wrap gap-2"
        >
          {teamRoles.map((item) => (
            <Button
              key={item}
              size="sm"
              variant={role === item ? "primary" : "secondary"}
              aria-pressed={role === item}
              onClick={() => setRole(item)}
            >
              {t(
                item === "dispatcher"
                  ? "people.dispatchers"
                  : "people.technicians",
              )}
            </Button>
          ))}
        </div>
      ) : null}
      <PeopleTable
        key={team ? role : "client"}
        caption={title}
        role={team ? role : undefined}
        showSkills={team}
        actions={actions}
      />
      {dialog?.type === "invite" && (
        <InvitePersonDialog
          teamRole={team ? role : undefined}
          onClose={close}
          onInvited={(invitedRole) => {
            if (
              team &&
              (invitedRole === "dispatcher" || invitedRole === "our_technician")
            )
              setRole(invitedRole);
          }}
        />
      )}
      {dialog?.type === "skills" && (
        <SkillsDialog person={dialog.person} onClose={close} />
      )}
      {dialog?.type === "deactivate" && (
        <DeactivatePersonDialog person={dialog.person} onClose={close} />
      )}
    </section>
  );
};

export const TeamPage = () => {
  return <PeoplePage team />;
};

export const ClientUsersPage = () => {
  return <PeoplePage team={false} />;
};
