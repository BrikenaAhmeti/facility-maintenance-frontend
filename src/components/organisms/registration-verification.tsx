import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { useRegistrationVerification } from "@/features/registration/api/use-registration";
import { verificationCodeSchema } from "@/features/registration/registration-forms";
import { resendDelayMs } from "@/features/registration/registration-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

export const RegistrationVerification = ({
  requestId,
  resendAt = 0,
}: {
  requestId: string;
  resendAt?: number;
}) => {
  const { t } = useTranslation("registration");
  const { submit, pending, error } = useRegistrationVerification(requestId);
  const { field, validate, reset } = useFormValidation(
    verificationCodeSchema(t),
    { code: "" },
  );
  const [verified, setVerified] = useState(false);
  const [resent, setResent] = useState(false);
  const [lastAction, setLastAction] = useState<"verify" | "resend">("verify");
  const [attemptedCode, setAttemptedCode] = useState("");
  const [now, setNow] = useState(Date.now);
  const [deadline, setDeadline] = useState(resendAt);
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1_000));

  useEffect(() => {
    if (!deadline) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= deadline) window.clearInterval(timer);
    }, 1_000);
    return () => window.clearInterval(timer);
  }, [deadline]);

  const code = field("code");
  const errorCode = error instanceof ApiError ? error.code : undefined;
  const codeError =
    errorCode === "VERIFICATION_CODE_INVALID"
      ? t("errors.invalidCode")
      : errorCode === "VERIFICATION_CODE_EXPIRED"
        ? t("errors.expiredCode")
        : undefined;
  const resendLimited = errorCode === "VERIFICATION_RESEND_RATE_LIMITED";

  if (verified) {
    return (
      <section className="mt-6 space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("done.title")}
        </h1>
        <p className="max-w-prose text-sm text-slate-700">
          {t("done.message")}
        </p>
        <Link
          to="/login"
          className="inline-block rounded-sm text-sm font-semibold text-blue-800 underline underline-offset-4"
        >
          {t("signIn")}
        </Link>
      </section>
    );
  }

  const resend = async () => {
    if (pending || seconds > 0) return;
    setLastAction("resend");
    setResent(false);
    const result = await submit({ resend: true });
    const time = Date.now();
    if (result.success) {
      reset({ code: "" });
      setNow(time);
      setDeadline(time + resendDelayMs);
      setResent(true);
    } else if (
      result.error instanceof ApiError &&
      result.error.code === "VERIFICATION_RESEND_RATE_LIMITED"
    ) {
      setNow(time);
      setDeadline(result.error.retryAt ?? time + resendDelayMs);
    }
  };

  return (
    <section className="mt-6 max-w-sm">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("verify.title")}
      </h1>
      <p className="mt-2 text-sm text-slate-700">{t("verify.instructions")}</p>
      <form
        className="mt-5 grid gap-4"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          const form = validate();
          if (!form.success || pending) return;
          setLastAction("verify");
          setAttemptedCode(form.data.code);
          setResent(false);
          const result = await submit(form.data);
          if (result.success) setVerified(true);
        }}
      >
        <FormField
          {...code}
          label={t("verify.code")}
          error={
            (code.value === attemptedCode ? codeError : undefined) ?? code.error
          }
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
        />
        {error && !codeError && !resendLimited ? (
          <p role="alert" className="text-sm text-red-700">
            {lastAction === "resend" ? t("errors.resend") : t("errors.verify")}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            loading={pending && lastAction === "verify"}
            disabled={pending}
          >
            {t("verify.submit")}
          </Button>
          <Button
            variant="secondary"
            onClick={() => void resend()}
            loading={pending && lastAction === "resend"}
            disabled={seconds > 0 || pending}
          >
            {seconds > 0
              ? t("verify.resendIn", { count: seconds })
              : t("verify.resend")}
          </Button>
        </div>
        {resent ? (
          <p role="status" className="text-sm text-slate-700">
            {t("verify.resent")}
          </p>
        ) : null}
      </form>
    </section>
  );
};
