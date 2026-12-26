import { Link, Outlet, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { BrandLogo } from "@/components/atoms/brand-logo";
import { LanguageSwitcher } from "@/components/molecules/language-switcher";
import { NotificationInbox } from "@/components/organisms/notification-inbox";
import { RegistrationNavigation } from "@/components/organisms/registration-navigation";
import { UserMenu } from "@/components/organisms/user-menu";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import {
  canManageClientTeam,
  canSchedule,
  canSchedulePreventive,
  canViewReports,
  clientRoles,
  roleHomes,
  roleLabels,
} from "@/features/auth/roles";
import { useNotificationSocket } from "@/features/notifications/api/use-notification-socket";
import { defaultBrandPalette } from "@/lib/brand";

const navigationLink =
  "flex min-h-10 min-w-0 items-center rounded-md px-3 py-2 text-sm font-semibold leading-snug text-brand-surface hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ground data-[status=active]:bg-brand-ground data-[status=active]:text-brand-deep";

export const DashboardLayout = ({ user }: { user: CurrentUser }) => {
  useNotificationSocket(user.userId);
  const { t } = useTranslation("common");
  const { t: management } = useTranslation("management");
  const { t: catalog } = useTranslation("catalog");
  const { t: plans } = useTranslation("plans");
  const { t: billing } = useTranslation("billing");
  const { t: layout } = useTranslation("layout");
  const { t: workOrders } = useTranslation("work-orders");
  const { t: rota } = useTranslation("rota");
  const { t: reporting } = useTranslation("reporting");
  const { t: activity } = useTranslation("activity");
  const { t: preventive } = useTranslation("preventive");
  const { t: notifications } = useTranslation("notifications");
  const home = roleHomes[user.role];
  const palette =
    useSearch({ from: "/dashboard-layout/settings", shouldThrow: false })
      ?.palette ?? defaultBrandPalette;

  return (
    <div
      data-brand-palette={palette}
      className="flex min-h-dvh flex-col bg-brand-ground text-brand-deep"
    >
      <header className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-brand-border bg-brand-surface px-3 py-2 sm:gap-4 sm:px-6">
        <Link
          to={home}
          className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent-text"
        >
          <BrandLogo palette={palette} className="w-28 sm:w-44" />
        </Link>
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <LanguageSwitcher />
          <NotificationInbox userId={user.userId} />
          <UserMenu user={user} />
        </div>
      </header>
      <div className="flex-1 md:grid md:grid-cols-[14rem_minmax(0,1fr)]">
        <aside className="bg-brand-deep p-3 md:p-4">
          <nav
            aria-label={t("mainNavigation")}
            className="grid grid-cols-2 gap-1 sm:grid-cols-3 md:grid-cols-1"
          >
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
            {canViewReports(user) && (
              <Link to="/reports" className={navigationLink}>
                {reporting("reports.title")}
              </Link>
            )}
            {canViewReports(user) && (
              <Link
                to={
                  user.role === "platform_admin"
                    ? "/admin/activity"
                    : "/client/activity"
                }
                className={navigationLink}
              >
                {activity("title")}
              </Link>
            )}
            {canSchedulePreventive(user) && (
              <Link to="/schedules" className={navigationLink}>
                {preventive("title")}
              </Link>
            )}
            {user.role === "platform_admin" && (
              <>
                <Link to="/admin/failed-deliveries" className={navigationLink}>
                  {notifications("title")}
                </Link>
                <RegistrationNavigation className={navigationLink} />
                <Link to="/admin/team" className={navigationLink}>
                  {management("people.team")}
                </Link>
                <Link to="/admin/clients" className={navigationLink}>
                  {management("clients.title")}
                </Link>
                <Link to="/admin/catalog" className={navigationLink}>
                  {catalog("title")}
                </Link>
                <Link to="/admin/plans" className={navigationLink}>
                  {plans("title")}
                </Link>
              </>
            )}
            {canManageClientTeam(user) && (
              <Link to="/client/users" className={navigationLink}>
                {management("people.users")}
              </Link>
            )}
            {canSchedule(user) && (
              <Link to="/rota" className={navigationLink}>
                {rota("title")}
              </Link>
            )}
            {clientRoles.some((role) => role === user.role) && (
              <Link to="/client/layout" className={navigationLink}>
                {layout("title")}
              </Link>
            )}
            {user.role === "client_admin" && (
              <Link to="/client/billing" className={navigationLink}>
                {billing("title")}
              </Link>
            )}
            <Link to="/settings" className={navigationLink}>
              {t("settings.title")}
            </Link>
          </nav>
        </aside>
        <main className="min-w-0 px-4 py-6 sm:px-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
