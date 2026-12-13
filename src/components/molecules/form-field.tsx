import { useId, type ComponentProps } from "react";
import { Input } from "@/components/atoms/input";

type FormFieldProps = ComponentProps<typeof Input> & {
  label: string;
  error?: string;
};

export const FormField = ({
  label,
  error,
  id,
  "aria-describedby": describedBy,
  ...inputProps
}: FormFieldProps) => {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const descriptionIds = [describedBy, error ? errorId : undefined]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="grid gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-slate-900">
        {label}
      </label>
      <Input
        {...inputProps}
        id={inputId}
        aria-invalid={Boolean(error) || inputProps["aria-invalid"]}
        aria-describedby={descriptionIds || undefined}
      />
      {error && (
        <p id={errorId} className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
};
