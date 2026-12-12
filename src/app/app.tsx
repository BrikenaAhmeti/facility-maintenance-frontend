import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
  RouterProvider,
} from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ProtectedRoute } from "@/app/protected-route";
import { QueryProvider } from "@/app/query-provider";
import { ToastProvider } from "@/app/toast-provider";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { AuthLayout } from "@/components/templates/auth-layout";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { useAuth } from "@/features/auth/auth-context";
import { authErrorMessage } from "@/features/auth/auth-error";
import { AuthProvider } from "@/features/auth/auth-provider";
import { roleHomes, type RoleHome } from "@/features/auth/roles";
import { ActivateAccountPage } from "@/pages/activate-account-page";
import { DashboardPage } from "@/pages/dashboard-page";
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
  component: LoginPage,
  beforeLoad: ({ context }) => {
    const user = context.getUser();
    if (user) throw redirect({ to: roleHomes[user.role], replace: true });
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

const dashboardLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "dashboard-layout",
  component: ProtectedRoute,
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

function roleRoute<Path extends RoleHome>(path: Path) {
  return createRoute({
    getParentRoute: () => dashboardLayoutRoute,
    path,
    beforeLoad: ({ context }) => {
      const home = roleHomes[context.user.role];
      if (path !== home) throw redirect({ to: home, replace: true });
    },
    component: DashboardPage,
  });
}

const router = createRouter({
  routeTree: rootRoute.addChildren([
    indexRoute,
    authLayoutRoute.addChildren([
      loginRoute,
      activateRoute,
      forgotPasswordRoute,
      resetPasswordRoute,
    ]),
    dashboardLayoutRoute.addChildren([
      dashboardRoute,
      profileRoute,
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

function AuthRouter() {
  const { error, getUser, isLoading, retry } = useAuth();
  const { t } = useTranslation("auth");
  if (!error && !isLoading) {
    return <RouterProvider router={router} context={{ getUser }} />;
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-slate-100 p-4 text-slate-950">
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
}

export default function App() {
  return (
    <QueryProvider>
      <ToastProvider>
        <AuthProvider>
          <AuthRouter />
        </AuthProvider>
      </ToastProvider>
    </QueryProvider>
  );
}
