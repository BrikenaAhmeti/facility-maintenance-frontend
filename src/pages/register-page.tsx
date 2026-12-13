import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useId, useState, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { RegistrationVerification } from "@/components/organisms/registration-verification";
import { useRegistrationSubmission } from "@/features/registration/api/use-registration";
import {
  registrationContactSchema,
  registrationSetupSchema,
  type RegistrationSetup,
} from "@/features/registration/registration-forms";
import {
  clientTypes,
  maintenanceModes,
  resendDelayMs,
} from "@/features/registration/registration-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

const initialContact = {
  fullName: "",
  email: "",
  phone: "",
  organizationName: "",
  businessNumber: "",
  buildingName: "",
  unitCount: "",
};

type Contact = typeof initialContact;
type Choice = { value: string; label: string; description: string };
type ChoiceField = Pick<
  ComponentProps<"input">,
  "name" | "value" | "onChange" | "onBlur"
> & { error?: string };

const ChoiceCards = ({
  label,
  choices,
  field,
}: {
  label: string;
  choices: Choice[];
  field: ChoiceField;
}) => {
  const errorId = useId();
  return (
    <fieldset
      aria-invalid={Boolean(field.error)}
      aria-describedby={field.error ? errorId : undefined}
    >
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div
        className={
          "grid gap-2 " +
          (choices.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")
        }
      >
        {choices.map(({ value, label, description }) => (
          <label
            key={value}
            className="flex cursor-pointer gap-2 rounded-lg border border-slate-300 p-3 hover:bg-slate-50 has-checked:border-blue-700 has-checked:bg-blue-50"
          >
            <input
              name={field.name}
              type="radio"
              value={value}
              checked={field.value === value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              className="mt-0.5 size-4 shrink-0 accent-blue-700"
              required
            />
            <span className="grid gap-1">
              <span className="text-sm font-semibold">{label}</span>
              <span className="text-sm text-slate-600">{description}</span>
            </span>
          </label>
        ))}
      </div>
      {field.error ? (
        <p id={errorId} className="mt-2 text-sm text-red-700">
          {field.error}
        </p>
      ) : null}
    </fieldset>
  );
};

const RegistrationChoices = ({
  initial,
  onContinue,
}: {
  initial: RegistrationSetup | null;
  onContinue: (setup: RegistrationSetup) => void;
}) => {
  const { t } = useTranslation("registration");
  const { field, validate } = useFormValidation(
    registrationSetupSchema(t),
    initial ?? { organizationType: "", maintenanceMode: "" },
  );

  return (
    <section className="mt-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("wizard.title")}
      </h1>
      <form
        className="mt-5 grid gap-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const form = validate();
          if (form.success) onContinue(form.data);
        }}
      >
        <ChoiceCards
          label={t("clientType")}
          choices={clientTypes.map((value) => ({
            value,
            label: t(`clientTypes.${value}.label`),
            description: t(`clientTypes.${value}.description`),
          }))}
          field={field("organizationType")}
        />
        <ChoiceCards
          label={t("maintenanceMode")}
          choices={maintenanceModes.map((value) => ({
            value,
            label: t(`maintenanceModes.${value}.label`),
            description: t(`maintenanceModes.${value}.description`),
          }))}
          field={field("maintenanceMode")}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/login"
            className="rounded-sm text-sm font-semibold text-blue-800 underline underline-offset-4"
          >
            {t("signIn")}
          </Link>
          <Button type="submit">{t("wizard.continue")}</Button>
        </div>
      </form>
    </section>
  );
};

const RegistrationContact = ({
  setup,
  initial,
  onBack,
  onSubmitted,
}: {
  setup: RegistrationSetup;
  initial: Contact;
  onBack: (values: Contact) => void;
  onSubmitted: (id: string, resendAt: number) => Promise<void>;
}) => {
  const { t } = useTranslation("registration");
  const { submit, pending, error } = useRegistrationSubmission();
  const { values, field, validate } = useFormValidation(
    registrationContactSchema(t, setup.organizationType),
    initial,
  );
  const [attemptedEmail, setAttemptedEmail] = useState("");
  const email = field("email");
  const duplicate = error instanceof ApiError && error.code === "EMAIL_IN_USE";

  return (
    <section className="mt-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("wizard.contact")}
      </h1>
      <form
        className="mt-5 grid gap-4"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          const form = validate();
          if (!form.success) return;
          setAttemptedEmail(form.data.email);
          const result = await submit({ ...setup, ...form.data });
          if (result.success)
            await onSubmitted(result.data.id, Date.now() + resendDelayMs);
        }}
      >
        <FormField
          {...field("fullName")}
          label={t("fullName")}
          autoComplete="name"
          required
        />
        <FormField
          {...email}
          label={t("email")}
          type="email"
          autoComplete="email"
          error={
            duplicate && email.value.trim().toLowerCase() === attemptedEmail
              ? t("errors.emailInUse")
              : email.error
          }
          required
        />
        <FormField
          {...field("phone")}
          label={t("phone")}
          type="tel"
          autoComplete="tel"
        />
        {setup.organizationType === "business" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              {...field("organizationName")}
              label={t("companyName")}
              autoComplete="organization"
              required
            />
            <FormField
              {...field("businessNumber")}
              label={t("companyNumber")}
              required
            />
          </div>
        ) : null}
        {setup.organizationType === "building" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              {...field("buildingName")}
              label={t("buildingName")}
              required
            />
            <FormField
              {...field("unitCount")}
              label={t("unitCount")}
              inputMode="numeric"
              required
            />
          </div>
        ) : null}
        {error && !duplicate ? (
          <p role="alert" className="text-sm text-red-700">
            {t("errors.submit")}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-between gap-3">
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => onBack(values)}
          >
            {t("wizard.back")}
          </Button>
          <Button type="submit" loading={pending}>
            {t("wizard.sendCode")}
          </Button>
        </div>
      </form>
    </section>
  );
};

export const RegisterPage = () => {
  const { requestId } = useSearch({ from: "/registration-layout/register" });
  const navigate = useNavigate({ from: "/register" });
  const [setup, setSetup] = useState<RegistrationSetup | null>(null);
  const [contact, setContact] = useState(initialContact);
  const [step, setStep] = useState<"setup" | "contact">("setup");
  const [receipt, setReceipt] = useState<{
    id: string;
    resendAt: number;
  } | null>(null);

  if (requestId) {
    return (
      <RegistrationVerification
        key={requestId}
        requestId={requestId}
        resendAt={receipt?.id === requestId ? receipt.resendAt : undefined}
      />
    );
  }
  if (step === "contact" && setup) {
    return (
      <RegistrationContact
        setup={setup}
        initial={contact}
        onBack={(values) => {
          setContact(values);
          setStep("setup");
        }}
        onSubmitted={async (id, resendAt) => {
          setReceipt({ id, resendAt });
          await navigate({ search: { requestId: id }, replace: true });
        }}
      />
    );
  }
  return (
    <RegistrationChoices
      initial={setup}
      onContinue={(selection) => {
        setSetup(selection);
        setStep("contact");
      }}
    />
  );
};

export const VerifyEmailPage = () => {
  const { t } = useTranslation("registration");
  const { requestId } = useSearch({
    from: "/registration-layout/verify-email",
  });
  if (requestId)
    return <RegistrationVerification key={requestId} requestId={requestId} />;
  return (
    <section className="mt-6 space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("verify.title")}
      </h1>
      <p role="alert" className="text-sm text-red-700">
        {t("errors.invalidLink")}
      </p>
      <Link
        to="/register"
        className="rounded-sm text-sm font-semibold text-blue-800 underline underline-offset-4"
      >
        {t("wizard.title")}
      </Link>
    </section>
  );
};
