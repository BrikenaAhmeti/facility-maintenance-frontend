import { useId, type ComponentProps } from "react";

type TextareaFieldProps = ComponentProps<"textarea"> & {
  label: string;
  error?: string;
};

export const TextareaField = ({
  label,
  error,
  id,
  ...props
}: TextareaFieldProps) => {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = inputId + "-error";

  return (
    <div className="grid gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-slate-900">
        {label}
      </label>
      <textarea
        {...props}
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className="w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:bg-slate-100 aria-invalid:border-red-700"
      />
      {error && (
        <p id={errorId} className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
};
