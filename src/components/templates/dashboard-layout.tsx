import { Link, Outlet } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/molecules/language-switcher";
import { RegistrationNavigation } from "@/components/organisms/registration-navigation";
import { UserMenu } from "@/components/organisms/user-menu";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { roleHomes, roleLabels } from "@/features/auth/roles";

const navigationLink =
  "block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 data-[status=active]:bg-blue-50 data-[status=active]:text-blue-800";

export const DashboardLayout = ({ user }: { user: CurrentUser }) => {
  const { t } = useTranslation("common");
  const { t: management } = useTranslation("management");
  const { t: catalog } = useTranslation("catalog");
  const { t: layout } = useTranslation("layout");
  const { t: workOrders } = useTranslation("work-orders");
  const home = roleHomes[user.role];

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-950">
      <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <p className="font-semibold tracking-tight">{t("appName")}</p>
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <LanguageSwitcher />
          <UserMenu user={user} />
        </div>
      </header>
      <div className="flex-1 md:grid md:grid-cols-[14rem_minmax(0,1fr)]">
        <aside className="border-b border-slate-200 bg-white p-3 md:border-r md:border-b-0 md:p-4">
          <nav aria-label={t("mainNavigation")} className="grid gap-1">
            <Link
              to={home}
              activeOptions={{ exact: true }}
              className={navigationLink}
            >
              {t(roleLabels[home])}
            </Link>
            <Link to="/report" className={navigationLink}>
              {workOrders("report.title")}
            </Link>
            <Link to="/work-orders" className={navigationLink}>
              {workOrders("list.title")}
            </Link>
            {user.role === "platform_admin" && (
              <>
                <RegistrationNavigation />
                <Link to="/admin/team" className={navigationLink}>
                  {management("people.team")}
                </Link>
                <Link to="/admin/clients" className={navigationLink}>
                  {management("clients.title")}
                </Link>
                <Link to="/admin/catalog" className={navigationLink}>
                  {catalog("title")}
                </Link>
              </>
            )}
            {user.role === "client_admin" && (
              <>
                <Link to="/client/users" className={navigationLink}>
                  {management("people.users")}
                </Link>
                <Link to="/client/layout" className={navigationLink}>
                  {layout("title")}
                </Link>
              </>
            )}
          </nav>
        </aside>
        <main className="min-w-0 px-4 py-6 sm:px-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
