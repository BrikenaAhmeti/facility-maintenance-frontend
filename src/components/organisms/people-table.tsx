import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { LoadError } from "@/components/molecules/load-error";
import { StatusBadge } from "@/components/molecules/status-badge";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/organisms/data-table";
import { usePeoplePage } from "@/features/people/api/use-people";
import type {
  Person,
  PersonRole,
  TeamOptions,
} from "@/features/people/people-model";

const statusTone = {
  active: "success",
  invited: "warning",
  deactivated: "neutral",
} as const;

export const PeopleTable = ({
  caption,
  role,
  orgId,
  showSkills = false,
  teamOptions,
  actions,
}: {
  caption: string;
  role?: PersonRole;
  orgId?: string;
  showSkills?: boolean;
  teamOptions?: TeamOptions;
  actions?: (person: Person) => ReactNode;
}) => {
  const { t } = useTranslation("management");
  const [page, setPage] = useState(1);
  const users = usePeoplePage({ page, role, orgId });
  const columns: DataTableColumn<Person>[] = [
    {
      id: "name",
      header: t("fields.member"),
      cell: ({ fullName, email }) => (
        <div className="min-w-44 wrap-anywhere">
          <p className="font-medium">{fullName}</p>
          <p className="text-slate-600">{email}</p>
        </div>
      ),
    },
    {
      id: "role",
      header: t("fields.role"),
      cell: ({ role }) => t(`roles.${role}`),
    },
    {
      id: "status",
      header: t("fields.status"),
      cell: ({ status }) => (
        <StatusBadge tone={statusTone[status]}>
          {t(`statuses.${status}`)}
        </StatusBadge>
      ),
    },
  ];
  const labels = (codes: string[], options: TeamOptions["skills"] = []) =>
    codes
      .map(
        (code) => options.find((option) => option.code === code)?.name ?? code,
      )
      .join(", ");
  if (showSkills || teamOptions) {
    columns.push({
      id: "skills",
      header: t("fields.skills"),
      cell: ({ skills, allSkills }) => (
        <span className="wrap-anywhere">
          {allSkills
            ? t("people.allSkills")
            : labels(skills, teamOptions?.skills)}
        </span>
      ),
    });
  }
  if (teamOptions) {
    columns.push({
      id: "cities",
      header: t("fields.cities"),
      cell: ({ cityCodes }) => labels(cityCodes, teamOptions.cities),
    });
  }
  if (teamOptions && !role) {
    columns.push({
      id: "supervisor",
      header: t("fields.supervision"),
      cell: ({ manageMaintenance }) =>
        manageMaintenance ? (
          <StatusBadge tone="success">{t("people.supervisor")}</StatusBadge>
        ) : null,
    });
  }
  if (actions)
    columns.push({ id: "actions", header: t("fields.actions"), cell: actions });

  if (users.isError) {
    return (
      <LoadError
        message={t("errors.loadUsers")}
        onRetry={() => void users.refetch()}
      />
    );
  }

  return (
    <DataTable
      caption={caption}
      columns={columns}
      rows={users.data?.data ?? []}
      getRowKey={({ userId }) => userId}
      loading={users.isPending}
      emptyMessage={t("people.empty")}
      pagination={
        users.data && {
          page,
          totalPages: users.data.meta.totalPages,
          onPageChange: setPage,
        }
      }
    />
  );
};
