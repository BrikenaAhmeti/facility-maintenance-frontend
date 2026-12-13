import type { ComponentProps } from "react";
import { Spinner } from "@/components/atoms/spinner";

const variantClasses = {
  primary:
    "border-transparent bg-blue-700 text-white enabled:hover:bg-blue-800",
  secondary:
    "border-slate-500 bg-white text-slate-950 enabled:hover:bg-slate-100",
  danger: "border-transparent bg-red-700 text-white enabled:hover:bg-red-800",
};

const sizeClasses = {
  sm: "min-h-8 px-3 text-sm",
  md: "min-h-10 px-4 text-sm",
};

type ButtonProps = ComponentProps<"button"> & {
  variant?: keyof typeof variantClasses;
  size?: keyof typeof sizeClasses;
  loading?: boolean;
};

export const Button = ({
  variant = "primary",
  size = "md",
  loading = false,
  type = "button",
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) => {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || props["aria-busy"]}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
};
