import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { useTranslation } from "react-i18next";
import { ToastContext, type ToastMessage } from "@/app/toast-context";

type Toast = ToastMessage & { id: number };

const toneClasses = {
  info: "border-slate-300 text-slate-950",
  success: "border-emerald-400 text-emerald-950",
  error: "border-red-400 text-red-950",
};

export const ToastProvider = ({ children }: PropsWithChildren) => {
  const { t } = useTranslation("common");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: ToastMessage) => {
      const id = ++nextId.current;
      setToasts((previous) => [...previous, { ...toast, id }]);
      if (toast.tone !== "error") {
        timers.current.set(
          id,
          setTimeout(() => dismiss(id), 5_000),
        );
      }
    },
    [dismiss],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) clearTimeout(timer);
      pending.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-50 ml-auto grid max-w-sm gap-2 sm:inset-x-6 sm:bottom-6">
        {toasts.map(({ id, message, tone = "info" }) => (
          <div
            key={id}
            className={`pointer-events-auto flex items-start justify-between gap-3 rounded-lg border bg-white px-4 py-2.5 shadow-sm ${toneClasses[tone]}`}
          >
            <p
              role={tone === "error" ? "alert" : "status"}
              className="py-1.5 text-sm wrap-anywhere"
            >
              {message}
            </p>
            <button
              type="button"
              aria-label={t("toast.dismiss")}
              onClick={() => dismiss(id)}
              className="inline-grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-xl hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
