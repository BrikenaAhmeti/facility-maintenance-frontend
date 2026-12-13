import type { ComponentProps } from "react";

export const Input = ({
  className = "",
  ...props
}: ComponentProps<"input">) => {
  return (
    <input
      {...props}
      className={`block w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:bg-slate-100 aria-invalid:border-red-700 ${className}`}
    />
  );
};
