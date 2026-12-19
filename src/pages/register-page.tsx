import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useId, useState, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { LoadError } from "@/components/molecules/load-error";
import { SelectField } from "@/components/molecules/select-field";
import { RegistrationAddresses } from "@/components/organisms/registration-addresses";
import {
  RegistrationAddOns,
  RegistrationQuoteSummary,
} from "@/components/organisms/registration-quote";
import { RegistrationVerification } from "@/components/organisms/registration-verification";
import {
  useCities,
  usePublishedPlans,
  useSegments,
} from "@/features/plans/api/use-plans";
import { catalogLabel } from "@/features/plans/plan-model";
import { useRegistrationQuote } from "@/features/registration/api/use-registration-quote";
import { useRegistrationSubmission } from "@/features/registration/api/use-registration";
import {
  registrationContactSchema,
  registrationEmailSchema,
  registrationSetupSchema,
  type RegistrationSetup,
} from "@/features/registration/registration-forms";
import {
  clientTypes,
  maintenanceModes,
  resendDelayMs,
} from "@/features/registration/registration-model";
import {
  allowedExtras,
  eligibleSegments,
  newRegistrationSite,
  registrationSitesSchema,
  scopesByType,
  selectedExtras,
  type QuoteInput,
  type RegistrationSiteValues,
} from "@/features/registration/registration-quote";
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

const unavailableQuoteCodes = new Set([
  "QUOTE_EXPIRED",
  "QUOTE_NOT_FOUND",
  "QUOTE_ALREADY_USED",
]);

type Contact = typeof initialContact;
type RegistrationDetails = {
  sites: RegistrationSiteValues[];
  segmentCode: string;
  planId: string;
  annual: boolean;
};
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
            className="flex cursor-pointer gap-2 rounded-lg border border-slate-300 p-3 hover:bg-slate-50 has-checked:border-brand-deep has-checked:bg-brand-ground/60"
          >
            <input
              name={field.name}
              type="radio"
              value={value}
              checked={field.value === value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              className="mt-0.5 size-4 shrink-0 accent-brand-deep"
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
  details,
  onDetailsChange,
  onBack,
  onSubmitted,
}: {
  setup: RegistrationSetup;
  initial: Contact;
  details: RegistrationDetails;
  onDetailsChange: (details: RegistrationDetails) => void;
  onBack: (values: Contact) => void;
  onSubmitted: (id: string, resendAt: number) => Promise<void>;
}) => {
  const { t, i18n } = useTranslation("registration");
  const { submit, pending, error } = useRegistrationSubmission();
  const { values, field, validate } = useFormValidation(
    registrationContactSchema(t, setup.organizationType),
    initial,
  );
  const [attemptedEmail, setAttemptedEmail] = useState("");
  const email = field("email");
  const errorCode = error instanceof ApiError ? error.code : undefined;
  const duplicate = errorCode === "EMAIL_IN_USE";
  const [attempted, setAttempted] = useState(false);
  const cities = useCities().data ?? [];
  const segmentQuery = useSegments();
  const segments = eligibleSegments(
    segmentQuery.data ?? [],
    setup.organizationType,
    details.sites,
  );
  const segmentCode =
    segments.length === 1
      ? segments[0].code
      : (segments.find(({ code }) => code === details.segmentCode)?.code ?? "");
  const plans = usePublishedPlans(setup.maintenanceMode, segmentCode);
  const customReview =
    (segmentQuery.isSuccess &&
      !segmentQuery.isFetching &&
      segments.length === 0) ||
    (plans.isSuccess && !plans.isFetching && plans.data.length === 0);
  const plan = plans.data?.find(({ id }) => id === details.planId);
  const siteForm = registrationSitesSchema(t, cities).safeParse(details.sites);
  const buyer = registrationEmailSchema(t).safeParse(values.email);
  const scopes = scopesByType[setup.organizationType];
  const extras = plan
    ? details.sites.map((site) =>
        selectedExtras(allowedExtras(plan, site.scope, segmentCode), site),
      )
    : [];
  const input: QuoteInput | null =
    plan &&
    buyer.success &&
    siteForm.success &&
    extras.every((extra) => extra !== null)
      ? {
          planVersionId: plan.id,
          segmentCode,
          buyerEmail: buyer.data,
          sites: siteForm.data.map(
            (
              { city, address, scope, staffCount, coveredUnitCount },
              index,
            ) => ({
              city,
              address,
              scope,
              staffCount,
              coveredUnitCount,
              ...(Object.keys(extras[index]).length > 0 && {
                extras: extras[index],
              }),
            }),
          ),
        }
      : null;
  const quote = useRegistrationQuote(input);
  const currentQuote =
    quote.quote && !quote.expired && !quote.pending && !quote.error
      ? quote.quote
      : undefined;
  const retired = Boolean(details.planId && plans.data && !plan);
  const update = (changes: Partial<RegistrationDetails>) =>
    onDetailsChange({ ...details, ...changes });
  const siteErrors = siteForm.error?.issues ?? [];
  const quoteCode =
    quote.error instanceof ApiError ? quote.error.code : undefined;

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
          setAttempted(true);
          const form = validate();
          if (
            !form.success ||
            !siteForm.success ||
            (!currentQuote && !customReview) ||
            (currentQuote && Date.parse(currentQuote.expiresAt) <= Date.now())
          )
            return;

          setAttemptedEmail(form.data.email);
          const billingPeriod = details.annual ? "annual" : "monthly";
          const registration = {
            ...setup,
            ...form.data,
            sites: siteForm.data.map(({ name, city, address, scope }) => ({
              name,
              city,
              address,
              scope,
            })),
          };
          const result = await submit(
            currentQuote
              ? { ...registration, quoteId: currentQuote.id, billingPeriod }
              : registration,
          );
          if (result.success) {
            await onSubmitted(result.data.id, Date.now() + resendDelayMs);
          } else if (
            result.error instanceof ApiError &&
            unavailableQuoteCodes.has(result.error.code)
          ) {
            await quote.refresh();
          }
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
        <fieldset
          className="grid gap-5 border-t border-brand-border pt-4"
          disabled={pending}
        >
          <RegistrationAddresses
            sites={details.sites}
            scopes={scopes}
            cities={cities}
            issues={attempted ? siteErrors : []}
            onChange={(sites) => update({ sites })}
          />
          {segmentQuery.isError && (
            <LoadError
              message={t("quote.loadSegmentsFailed")}
              onRetry={() => void segmentQuery.refetch()}
            />
          )}
          {segmentQuery.isPending && (
            <p role="status">{t("quote.loadingSegments")}</p>
          )}
          {segmentQuery.isSuccess && segments.length === 0 && (
            <p role="status">{t("quote.noSegments")}</p>
          )}
          {segments.length > 1 && (
            <SelectField
              label={t(
                setup.organizationType === "business"
                  ? "sites.businessType"
                  : "sites.segment",
              )}
              value={segmentCode}
              error={
                attempted && !segmentCode ? t("sites.chooseSegment") : undefined
              }
              onChange={(event) =>
                update({ segmentCode: event.currentTarget.value, planId: "" })
              }
              required
            >
              <option value="" disabled>
                {t("sites.chooseSegment")}
              </option>
              {segments.map((segment) => (
                <option key={segment.code} value={segment.code}>
                  {catalogLabel(segment, i18n.resolvedLanguage)}
                </option>
              ))}
            </SelectField>
          )}
          {plans.isError && (
            <LoadError
              message={t("quote.loadPlansFailed")}
              onRetry={() => void plans.refetch()}
            />
          )}
          {plans.isLoading && <p role="status">{t("quote.loadingPlans")}</p>}
          {plans.isSuccess && !plans.data.length && (
            <p role="status">{t("quote.noPlans")}</p>
          )}
          {retired && (
            <p role="alert" className="text-sm text-red-700">
              {t("quote.retired")}
            </p>
          )}
          {Boolean(plans.data?.length) && (
            <ChoiceCards
              label={t("quote.plan")}
              choices={(plans.data ?? []).map(
                ({ id, name, maintenanceMode }) => ({
                  value: id,
                  label: name,
                  description: t(
                    `maintenanceModes.${maintenanceMode}.description`,
                  ),
                }),
              )}
              field={{
                name: "planVersion",
                value: plan?.id ?? "",
                error:
                  attempted && !plan && !retired
                    ? t("quote.choosePlan")
                    : undefined,
                onChange: (event) =>
                  update({ planId: event.currentTarget.value }),
              }}
            />
          )}
          {plan && (
            <RegistrationAddOns
              plan={plan}
              segmentCode={segmentCode}
              sites={details.sites}
              onChange={(sites) => update({ sites })}
            />
          )}
          {plan && !input && (
            <p className="text-sm text-slate-700">
              {t("quote.completeDetails")}
            </p>
          )}
          {quote.pending && <p role="status">{t("quote.refreshing")}</p>}
          {quote.error && (
            <LoadError
              message={t(
                quoteCode === "QUOTE_PLAN_NOT_AVAILABLE"
                  ? "quote.retired"
                  : quoteCode === "QUOTE_EXTRA_INCOMPATIBLE"
                    ? "quote.incompatible"
                    : quoteCode === "QUOTE_DUPLICATE_ADDRESS"
                      ? "sites.duplicate"
                      : "quote.quoteFailed",
              )}
              onRetry={() => void quote.refresh()}
            />
          )}
          {quote.expired && !quote.pending && !quote.error && (
            <LoadError
              message={t("quote.expired")}
              onRetry={() => void quote.refresh()}
            />
          )}
          {customReview && (
            <p className="text-sm text-brand-deep">{t("quote.customReview")}</p>
          )}
          {currentQuote && (
            <RegistrationQuoteSummary
              quote={currentQuote}
              annual={details.annual}
              onPeriodChange={(annual) => update({ annual })}
            />
          )}
        </fieldset>
        {Boolean(error) && !duplicate && (
          <p role="alert" className="text-sm text-red-700">
            {t(
              errorCode === "REGISTRATION_DUPLICATE_ADDRESS"
                ? "sites.duplicate"
                : errorCode === "QUOTE_SITES_MISMATCH"
                  ? "quote.sitesMismatch"
                  : unavailableQuoteCodes.has(errorCode ?? "")
                    ? "quote.updated"
                    : "errors.submit",
            )}
          </p>
        )}
        <div className="flex flex-wrap justify-between gap-3">
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => onBack(values)}
          >
            {t("wizard.back")}
          </Button>
          <Button type="submit" loading={pending} disabled={quote.pending}>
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
  const [details, setDetails] = useState<RegistrationDetails>(() => ({
    sites: [newRegistrationSite("home")],
    segmentCode: "",
    planId: "",
    annual: false,
  }));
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
        details={details}
        onDetailsChange={setDetails}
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
        const scopes = scopesByType[selection.organizationType];
        if (
          setup?.organizationType !== selection.organizationType ||
          setup.maintenanceMode !== selection.maintenanceMode
        ) {
          setDetails((previous) => ({
            ...previous,
            planId: "",
            segmentCode:
              setup?.organizationType === selection.organizationType
                ? previous.segmentCode
                : "",
            sites: previous.sites.map((site) =>
              scopes.some((scope) => scope === site.scope)
                ? site
                : { ...site, scope: scopes[0] },
            ),
          }));
        }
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
