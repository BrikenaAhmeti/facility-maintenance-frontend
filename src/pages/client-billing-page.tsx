import { Navigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { OrganizationBilling } from "@/components/organisms/subscription-billing";
import { useAuth } from "@/features/auth/auth-context";
import { billingId } from "@/features/billing/billing-model";
import { roleHomes } from "@/features/auth/roles";

export const ClientBillingPage = () => {
  const { t } = useTranslation("billing");
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "client_admin")
    return <Navigate to={roleHomes[user.role]} replace />;
  const organizationId = billingId.safeParse(user.orgId).data;
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      {organizationId ? (
        <OrganizationBilling organizationId={organizationId} />
      ) : (
        <p>{t("noSubscription")}</p>
      )}
    </section>
  );
};
