import { Outlet } from "@tanstack/react-router";

export function AuthLayout() {
  return (
    <main className="grid min-h-dvh place-items-center bg-slate-100 p-4 text-slate-950">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <Outlet />
      </div>
    </main>
  );
}
