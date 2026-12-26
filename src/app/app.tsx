import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
  RouterProvider,
  type SearchSchemaInput,
} from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { QueryProvider } from "@/app/query-provider";
import { ToastProvider } from "@/app/toast-provider";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { AuthLayout } from "@/components/templates/auth-layout";
import {
  activitySearchSchema,
  type ActivitySearch,
} from "@/features/activity/activity-model";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { useAuth } from "@/features/auth/auth-context";
import { authErrorMessage } from "@/features/auth/auth-error";
import { AuthProvider } from "@/features/auth/auth-provider";
import {
  canManageClientTeam,
  canSchedule,
  canSchedulePreventive,
  canViewReports,
  clientRoles,
  roleHomes,
  type RoleHome,
} from "@/features/auth/roles";
import {
  billingId,
  recoveryTokenSchema,
} from "@/features/billing/billing-model";
import { saveRecoveryLink } from "@/features/billing/recovery-link";
import { layoutNodeId } from "@/features/layout/layout-model";
import { failedDeliverySearch } from "@/features/notifications/failed-delivery-model";
import {
  maxRegistrationPage,
  registrationId,
  registrationStatus,
} from "@/features/registration/registration-model";
import {
  workOrderFiltersSchema,
  workOrderSearchSchema,
  type WorkOrderFilters,
  type WorkOrderSearch,
} from "@/features/work-orders/work-order-list";
import { scheduleDate } from "@/features/scheduling/schedule-model";
import {
  preventiveSearchSchema,
  type PreventiveSearch,
} from "@/features/scheduling/preventive-model";
import {
  brandPalettes,
  defaultBrandPalette,
  type BrandPalette,
} from "@/lib/brand";
import { ActivateAccountPage } from "@/pages/activate-account-page";
import { ForgotPasswordPage } from "@/pages/forgot-password-page";
import { LoginPage } from "@/pages/login-page";
import { NotFoundPage } from "@/pages/not-found-page";
import { ProfilePage } from "@/pages/profile-page";
import { ResetPasswordPage } from "@/pages/reset-password-page";

const rootRoute = createRootRouteWithContext<{
  getUser: () => CurrentUser | null;
}>()({
  notFoundComponent: NotFoundPage,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: ({ context }) => {
    const user = context.getUser();
    throw redirect({
      to: user ? roleHomes[user.role] : "/login",
      replace: true,
    });
  },
});

const authLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "auth-layout",
  component: AuthLayout,
});

const loginRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: "login",
  validateSearch: ({
    setupLayout,
  }: { setupLayout?: boolean } & SearchSchemaInput) => ({
    setupLayout: setupLayout === true ? true : undefined,
  }),
  component: LoginPage,
  beforeLoad: ({ context, search }) => {
    const user = context.getUser();
    if (!user) return;
    const setup = search.setupLayout && user.role === "client_admin";
    throw redirect({
      to: setup ? "/client/layout" : roleHomes[user.role],
      search: setup ? { setup: true } : undefined,
      replace: true,
    });
  },
});

const activateRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: "activate",
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === "string" ? search.token : undefined,
  }),
  component: ActivateAccountPage,
});

const forgotPasswordRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: "forgot-password",
  component: ForgotPasswordPage,
});

const resetPasswordRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: "reset-password",
  component: ResetPasswordPage,
});

const registrationLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "registration-layout",
  component: () => <AuthLayout wide />,
});

const verificationSearch = (
  search: { requestId?: string } & SearchSchemaInput,
) => {
  return { requestId: registrationId.safeParse(search.requestId).data };
};

const registerRoute = createRoute({
  getParentRoute: () => registrationLayoutRoute,
  path: "register",
  validateSearch: verificationSearch,
  component: lazyRouteComponent(
    () => import("@/pages/register-page"),
    "RegisterPage",
  ),
});

const verifyEmailRoute = createRoute({
  getParentRoute: () => registrationLayoutRoute,
  path: "verify-email",
  validateSearch: verificationSearch,
  component: lazyRouteComponent(
    () => import("@/pages/register-page"),
    "VerifyEmailPage",
  ),
});

const checkoutRoute = createRoute({
  getParentRoute: () => registrationLayoutRoute,
  path: "checkout",
  validateSearch: ({
    requestId,
    method,
  }: { requestId?: string; method?: "cash" } & SearchSchemaInput) => ({
    requestId: registrationId.safeParse(requestId).data,
    method: method === "cash" ? method : undefined,
  }),
  component: lazyRouteComponent(
    () => import("@/pages/checkout-page"),
    "CheckoutPage",
  ),
});

const billingRecoveryRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: "subscription-recovery",
  validateSearch: ({
    subscriptionId,
    token,
  }: { subscriptionId?: string; token?: string } & SearchSchemaInput) => ({
    subscriptionId: billingId.safeParse(subscriptionId).data,
    token: recoveryTokenSchema.safeParse(token).data,
  }),
  beforeLoad: ({ search, context }) => {
    const { subscriptionId, token } = search;
    if (!token) return;
    const user = context.getUser();
    if (subscriptionId && (!user || user.role === "client_admin"))
      saveRecoveryLink(subscriptionId, token);
    throw redirect({
      to: "/subscription-recovery",
      search: { subscriptionId },
      replace: true,
    });
  },
  component: lazyRouteComponent(
    () => import("@/pages/billing-recovery-page"),
    "BillingRecoveryPage",
  ),
});

const dashboardLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "dashboard-layout",
  component: lazyRouteComponent(
    () => import("@/app/protected-route"),
    "ProtectedRoute",
  ),
  beforeLoad: ({ context }) => {
    const user = context.getUser();
    if (!user) throw redirect({ to: "/login", replace: true });
    return { user };
  },
});

const dashboardRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "dashboard",
  beforeLoad: ({ context }) => {
    throw redirect({ to: roleHomes[context.user.role], replace: true });
  },
});

const profileRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "profile",
  component: ProfilePage,
});

const settingsRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "settings",
  validateSearch: ({
    palette,
  }: { palette?: BrandPalette } & SearchSchemaInput) => ({
    palette: brandPalettes.find(
      (option) => option !== defaultBrandPalette && option === palette,
    ),
  }),
  component: lazyRouteComponent(
    () => import("@/pages/settings-page"),
    "SettingsPage",
  ),
});

const reportRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "report",
  component: lazyRouteComponent(
    () => import("@/pages/report-page"),
    "ReportPage",
  ),
});

const workOrderSearch = (search: WorkOrderSearch & SearchSchemaInput) =>
  workOrderSearchSchema.parse(search);

const workOrdersRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "work-orders",
  validateSearch: workOrderSearch,
  component: lazyRouteComponent(
    () => import("@/pages/work-orders-page"),
    "WorkOrdersPage",
  ),
});

const workOrderRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "work-orders/$id",
  validateSearch: workOrderSearch,
  component: lazyRouteComponent(
    () => import("@/pages/work-order-page"),
    "WorkOrderPage",
  ),
});

const requireAccess = (allowed: (user: CurrentUser) => boolean) => {
  return ({
    context: { getUser },
  }: {
    context: { getUser: () => CurrentUser | null };
  }) => {
    const user = getUser();
    if (!user) throw redirect({ to: "/login", replace: true });
    if (!allowed(user))
      throw redirect({ to: roleHomes[user.role], replace: true });
  };
};

const requireRole = (...roles: CurrentUser["role"][]) =>
  requireAccess((user) => roles.includes(user.role));

const reportsRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "reports",
  beforeLoad: requireAccess(canViewReports),
  validateSearch: (search: WorkOrderFilters & SearchSchemaInput) =>
    workOrderFiltersSchema.parse(search),
  component: lazyRouteComponent(
    () => import("@/pages/reports-page"),
    "ReportsPage",
  ),
});

const registrationReviewRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "admin/registrations",
  validateSearch: ({
    status,
    page,
  }: { status?: string; page?: number } & SearchSchemaInput) => ({
    status: registrationStatus.safeParse(status).data ?? "pending",
    page:
      typeof page === "number" &&
      Number.isInteger(page) &&
      page >= 1 &&
      page <= maxRegistrationPage
        ? page
        : 1,
  }),
  beforeLoad: requireRole("platform_admin"),
  component: lazyRouteComponent(
    () => import("@/pages/registration-review-page"),
    "RegistrationReviewPage",
  ),
});

const teamRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "admin/team",
  beforeLoad: requireRole("platform_admin"),
  component: lazyRouteComponent(
    () => import("@/pages/people-page"),
    "TeamPage",
  ),
});

const clientUsersRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "client/users",
  beforeLoad: requireAccess(canManageClientTeam),
  component: lazyRouteComponent(
    () => import("@/pages/people-page"),
    "ClientUsersPage",
  ),
});

const clientBillingRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "client/billing",
  beforeLoad: requireRole("client_admin"),
  validateSearch: ({ change }: { change?: string } & SearchSchemaInput) => ({
    change: billingId.safeParse(change).data,
  }),
  component: lazyRouteComponent(
    () => import("@/pages/client-billing-page"),
    "ClientBillingPage",
  ),
});

const rotaRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "rota",
  validateSearch: ({ week }: { week?: string } & SearchSchemaInput) => ({
    week: scheduleDate.safeParse(week).data,
  }),
  beforeLoad: requireAccess(canSchedule),
  component: lazyRouteComponent(() => import("@/pages/rota-page"), "RotaPage"),
});

const preventiveRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "schedules",
  beforeLoad: requireAccess(canSchedulePreventive),
  validateSearch: (search: PreventiveSearch & SearchSchemaInput) =>
    preventiveSearchSchema.parse(search),
  component: lazyRouteComponent(
    () => import("@/pages/preventive-visits-page"),
    "PreventiveVisitsPage",
  ),
});

const activitySearch = (search: ActivitySearch & SearchSchemaInput) =>
  activitySearchSchema.parse(search);

const platformActivityRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "admin/activity",
  beforeLoad: requireRole("platform_admin"),
  validateSearch: activitySearch,
  component: lazyRouteComponent(
    () => import("@/pages/activity-page"),
    "PlatformActivityPage",
  ),
});

const failedDeliveriesRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "admin/failed-deliveries",
  beforeLoad: requireRole("platform_admin"),
  validateSearch: failedDeliverySearch.parse,
  component: lazyRouteComponent(
    () => import("@/pages/failed-deliveries-page"),
    "FailedDeliveriesPage",
  ),
});

const clientActivityRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "client/activity",
  beforeLoad: requireRole("client_admin"),
  validateSearch: activitySearch,
  component: lazyRouteComponent(
    () => import("@/pages/activity-page"),
    "ClientActivityPage",
  ),
});

const clientLayoutRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "client/layout",
  beforeLoad: requireRole(...clientRoles),
  validateSearch: ({
    nodeId,
    tab,
    setup,
  }: {
    nodeId?: string;
    tab?: "shared";
    setup?: boolean;
  } & SearchSchemaInput) => ({
    nodeId: layoutNodeId.safeParse(nodeId).data?.toLowerCase(),
    tab: tab === "shared" ? ("shared" as const) : undefined,
    setup: setup === true ? true : undefined,
  }),
  component: lazyRouteComponent(
    () => import("@/pages/client-layout-page"),
    "ClientLayoutPage",
  ),
});

const clientLayoutQrRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "client/layout/$nodeId/qr",
  beforeLoad: requireRole("client_admin"),
  component: lazyRouteComponent(
    () => import("@/pages/client-layout-qr-page"),
    "ClientLayoutQrPage",
  ),
});

const clientsRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "admin/clients",
  beforeLoad: requireRole("platform_admin"),
  component: lazyRouteComponent(
    () => import("@/pages/clients-page"),
    "ClientsPage",
  ),
});

const catalogRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "admin/catalog",
  beforeLoad: requireRole("platform_admin"),
  component: lazyRouteComponent(
    () => import("@/pages/catalog-page"),
    "CatalogPage",
  ),
});

const plansRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "admin/plans",
  beforeLoad: requireRole("platform_admin"),
  component: lazyRouteComponent(
    () => import("@/pages/plans-page"),
    "PlansPage",
  ),
});

const clientDetailRoute = createRoute({
  getParentRoute: () => dashboardLayoutRoute,
  path: "admin/clients/$id",
  beforeLoad: requireRole("platform_admin", "dispatcher", "our_technician"),
  validateSearch: ({
    pending,
    cash,
  }: { pending?: boolean; cash?: boolean } & SearchSchemaInput) => ({
    pending: pending === true || undefined,
    cash: cash === true || undefined,
  }),
  component: lazyRouteComponent(
    () => import("@/pages/client-detail-page"),
    "ClientDetailPage",
  ),
});

const roleRoute = <Path extends RoleHome>(path: Path) => {
  return createRoute({
    getParentRoute: () => dashboardLayoutRoute,
    path,
    beforeLoad: ({ context }) => {
      const home = roleHomes[context.user.role];
      if (path !== home) throw redirect({ to: home, replace: true });
    },
    component: lazyRouteComponent(
      () => import("@/pages/dashboard-page"),
      "DashboardPage",
    ),
  });
};

const router = createRouter({
  routeTree: rootRoute.addChildren([
    indexRoute,
    clientLayoutQrRoute,
    registrationLayoutRoute.addChildren([
      registerRoute,
      verifyEmailRoute,
      checkoutRoute,
    ]),
    authLayoutRoute.addChildren([
      loginRoute,
      activateRoute,
      forgotPasswordRoute,
      resetPasswordRoute,
      billingRecoveryRoute,
    ]),
    dashboardLayoutRoute.addChildren([
      dashboardRoute,
      profileRoute,
      settingsRoute,
      reportRoute,
      workOrdersRoute,
      workOrderRoute,
      reportsRoute,
      registrationReviewRoute,
      teamRoute,
      clientUsersRoute,
      clientBillingRoute,
      rotaRoute,
      preventiveRoute,
      platformActivityRoute,
      failedDeliveriesRoute,
      clientActivityRoute,
      clientLayoutRoute,
      clientsRoute,
      catalogRoute,
      plansRoute,
      clientDetailRoute,
      roleRoute("/admin"),
      roleRoute("/dispatch"),
      roleRoute("/client"),
      roleRoute("/tech"),
    ]),
  ]),
  context: { getUser: () => null },
  notFoundMode: "root",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const AuthRouter = () => {
  const { error, getUser, isLoading, retry } = useAuth();
  const { t } = useTranslation("auth");
  if (!error && !isLoading) {
    return <RouterProvider router={router} context={{ getUser }} />;
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-brand-ground p-4 text-brand-deep">
      {error && !isLoading ? (
        <div className="space-y-3 text-center">
          <p role="alert">{authErrorMessage(t, error, "errors.restore")}</p>
          <Button onClick={() => void retry()}>{t("tryAgain")}</Button>
        </div>
      ) : (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Spinner />
          {t("sessionLoading")}
        </p>
      )}
    </main>
  );
};

const App = () => {
  return (
    <QueryProvider>
      <ToastProvider>
        <AuthProvider>
          <AuthRouter />
        </AuthProvider>
      </ToastProvider>
    </QueryProvider>
  );
};

export default App;
