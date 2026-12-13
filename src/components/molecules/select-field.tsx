import { useId, type ComponentProps } from "react";

type SelectFieldProps = ComponentProps<"select"> & {
  label: string;
  error?: string;
};

export const SelectField = ({
  label,
  error,
  id,
  children,
  ...props
}: SelectFieldProps) => {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = inputId + "-error";
  return (
    <div className="grid gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-slate-900">
        {label}
      </label>
      <select
        {...props}
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className="w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:bg-slate-100 aria-invalid:border-red-700"
      >
        {children}
      </select>
      {error ? (
        <p id={errorId} className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
};
