import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";

export function LoginPage() {
  return (
    <>
      <p className="text-sm font-semibold text-blue-800">
        Facility Maintenance
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Sign in</h1>
      <form className="mt-6 grid gap-4">
        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          required
        />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <Button type="submit" className="mt-2 w-full" disabled>
          Sign in
        </Button>
      </form>
    </>
  );
}
