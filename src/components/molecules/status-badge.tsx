import type { PropsWithChildren } from "react";

const toneClasses = {
  neutral: "bg-slate-100 text-slate-800",
  info: "bg-blue-100 text-blue-900",
  success: "bg-emerald-100 text-emerald-900",
  warning: "bg-amber-100 text-amber-950",
  danger: "bg-red-100 text-red-900",
};

type StatusBadgeProps = PropsWithChildren<{ tone?: keyof typeof toneClasses }>;

export const StatusBadge = ({
  tone = "neutral",
  children,
}: StatusBadgeProps) => {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${toneClasses[tone]}`}
    >
      {children}
    </span>
  );
};
