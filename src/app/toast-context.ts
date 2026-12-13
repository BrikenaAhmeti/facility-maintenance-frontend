import { createContext, useContext } from "react";

export type ToastMessage = {
  message: string;
  tone?: "info" | "success" | "error";
};

export const ToastContext = createContext<
  ((toast: ToastMessage) => void) | null
>(null);

export const useToast = () => {
  const showToast = useContext(ToastContext);
  if (!showToast) throw new Error("useToast requires ToastProvider");
  return showToast;
};
