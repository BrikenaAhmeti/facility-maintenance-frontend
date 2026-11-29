import { Link, Outlet } from "@tanstack/react-router";

export function DashboardLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-950">
      <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <p className="font-semibold tracking-tight">Facility Maintenance</p>
      </header>
      <div className="flex-1 md:grid md:grid-cols-[14rem_minmax(0,1fr)]">
        <aside className="border-b border-slate-200 bg-white p-3 md:border-r md:border-b-0 md:p-4">
          <nav aria-label="Main navigation">
            <Link
              to="/dashboard"
              className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 data-[status=active]:bg-blue-50 data-[status=active]:text-blue-800"
            >
              Dashboard
            </Link>
          </nav>
        </aside>
        <main className="min-w-0 px-4 py-6 sm:px-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
