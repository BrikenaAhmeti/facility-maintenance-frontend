import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { useAuthAction } from "@/features/auth/api/use-auth-action";
import { useAuth } from "@/features/auth/auth-context";
import { authErrorMessage } from "@/features/auth/auth-error";

export const UserMenu = ({ user }: { user: CurrentUser }) => {
  const { t } = useTranslation("auth");
  const { signOut } = useAuth();
  const { submit, error, pending } = useAuthAction(signOut);

  return (
    <details className="relative min-w-0">
      <summary
        aria-label={t("accountMenu", { name: user.fullName })}
        className="cursor-pointer truncate rounded-lg px-2 py-2 text-sm font-semibold hover:bg-brand-ground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent-text"
      >
        {user.fullName}
      </summary>
      <div className="absolute right-0 z-10 mt-2 w-56 space-y-3 rounded-lg border border-brand-border bg-brand-surface p-3 shadow-lg">
        <p className="break-all text-sm text-brand-accent-text">{user.email}</p>
        <Link
          to="/profile"
          className="block rounded-lg px-2 py-1.5 text-sm font-semibold hover:bg-brand-ground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent-text"
          onClick={(event) => {
            const menu = event.currentTarget.closest("details");
            if (menu) menu.open = false;
          }}
        >
          {t("profile.title")}
        </Link>
        <Button
          variant="secondary"
          size="sm"
          className="w-full"
          loading={pending}
          onClick={() => void submit(undefined)}
        >
          {t("signOut")}
        </Button>
        {error ? (
          <p role="alert" className="text-sm text-red-700">
            {authErrorMessage(t, error, "errors.signOut")}
          </p>
        ) : null}
      </div>
    </details>
  );
};
