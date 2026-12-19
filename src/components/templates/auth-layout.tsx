import { Outlet } from "@tanstack/react-router";
import { BrandLogo } from "@/components/atoms/brand-logo";
import { LanguageSwitcher } from "@/components/molecules/language-switcher";

export const AuthLayout = ({ wide = false }: { wide?: boolean } = {}) => {
  return (
    <main className="grid min-h-dvh place-items-center bg-brand-ground px-4 py-6 text-brand-deep">
      <div
        className={
          (wide ? "max-w-2xl" : "max-w-md") +
          " w-full rounded-2xl border border-brand-border border-t-4 border-t-brand-accent bg-brand-surface p-5 shadow-sm sm:p-8"
        }
      >
        <header className="mb-6 flex items-center justify-between gap-2 border-b border-brand-border pb-4">
          <BrandLogo className="w-40 min-w-0 sm:w-48" />
          <LanguageSwitcher />
        </header>
        <Outlet />
      </div>
    </main>
  );
};
