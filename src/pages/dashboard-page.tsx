import { useTranslation } from "react-i18next";
import { DispatchQueue } from "@/components/organisms/dispatch-queue";
import { ReportingOverview } from "@/components/organisms/reporting-overview";
import { WorkOrderOffers } from "@/components/organisms/work-order-offers";
import { useAuth } from "@/features/auth/auth-context";
import { roleHomes, roleLabels } from "@/features/auth/roles";

export const DashboardPage = () => {
  const { t } = useTranslation("common");
  const { user } = useAuth();
  const home = user && roleHomes[user.role];

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t(home ? roleLabels[home] : "dashboard")}
      </h1>
      {user && home === "/tech" && <WorkOrderOffers userId={user.userId} />}
      {user && home === "/dispatch" && <DispatchQueue user={user} />}
      {user && <ReportingOverview user={user} />}
    </div>
  );
};
