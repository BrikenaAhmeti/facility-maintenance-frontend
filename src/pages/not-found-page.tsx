import { Link } from "@tanstack/react-router";

export function NotFoundPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-slate-50 p-4 text-slate-950">
      <div className="space-y-4 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">
          Page not found
        </h1>
        <Link
          to="/login"
          className="inline-block rounded-sm text-sm font-semibold text-blue-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700"
        >
          Go to sign in
        </Link>
      </div>
    </main>
  );
}
