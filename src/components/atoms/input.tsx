import type { ComponentProps } from "react";

export const Input = ({
  className = "",
  ...props
}: ComponentProps<"input">) => {
  return (
    <input
      {...props}
      className={`block w-full rounded-lg border border-brand-accent-text/75 bg-white px-3 py-2 text-base text-brand-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent-text disabled:cursor-not-allowed disabled:bg-brand-ground aria-invalid:border-red-700 ${className}`}
    />
  );
};
