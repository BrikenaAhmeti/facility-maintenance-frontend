import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/app/toast-context";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { FormDialog } from "@/components/molecules/form-dialog";
import { FormField } from "@/components/molecules/form-field";
import { LoadError } from "@/components/molecules/load-error";
import { StatusBadge } from "@/components/molecules/status-badge";
import { TextareaField } from "@/components/molecules/textarea-field";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { euro } from "@/features/plans/plan-model";
import {
  useChangeEstimate,
  useEstimate,
} from "@/features/work-orders/api/use-estimates";
import {
  estimateFormSchema,
  estimatePermissions,
  type Estimate,
  type EstimateCost,
  type EstimateDecision,
  type EstimateInput,
} from "@/features/work-orders/estimate-model";
import type { WorkOrder } from "@/features/work-orders/work-order-model";
import { ApiError } from "@/lib/api-client";

const errorMessage = (error: unknown) => {
  const code = error instanceof ApiError ? error.code : undefined;
  switch (code) {
    case "WORK_ORDER_ESTIMATE_CHANGED":
      return "estimate.errors.changed";
    case "WORK_ORDER_ESTIMATE_DECIDED":
      return "estimate.errors.decided";
    case "WORK_ORDER_ESTIMATE_CLOSED":
      return "estimate.errors.closed";
    case "WORK_ORDER_VISIT_REQUIRED":
      return "estimate.acceptVisit";
    case "WORK_ORDER_ESTIMATE_BELOW_RECORDED_WORK":
      return "estimate.errors.recordedWork";
    default:
      return "estimate.errors.save";
  }
};

const EstimateBreakdown = ({ cost }: { cost: EstimateCost }) => {
  const { t, i18n } = useTranslation("work-orders");
  const money = (cents: number) => euro(cents, i18n.resolvedLanguage);
  const count = new Intl.NumberFormat(i18n.resolvedLanguage);
  return (
    <div className="space-y-3 text-sm">
      <dl className="grid gap-3 sm:grid-cols-3">
        <div>
          <dt className="font-medium">{t("estimate.totalMinutes")}</dt>
          <dd>{count.format(cost.minutes)}</dd>
        </div>
        <div>
          <dt className="font-medium">{t("estimate.includedMinutes")}</dt>
          <dd>{count.format(cost.includedMinutes)}</dd>
        </div>
        <div>
          <dt className="font-medium">{t("estimate.excessMinutes")}</dt>
          <dd>{count.format(cost.excessMinutes)}</dd>
        </div>
      </dl>
      <dl className="space-y-1 border-t border-brand-border pt-3">
        {(
          [
            ["labor", cost.laborCents],
            ["parts", cost.partsCents],
            ["extraVisit", cost.additionalVisitCents],
            ["total", cost.totalCents],
          ] as const
        ).map(([label, amount]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="font-medium">{t(`estimate.${label}`)}</dt>
            <dd className="tabular-nums">{money(amount)}</dd>
          </div>
        ))}
      </dl>
      {cost.parts.length > 0 && (
        <ul
          aria-label={t("estimate.parts")}
          className="list-disc space-y-1 pl-5"
        >
          {cost.parts.map((part, index) => (
            <li key={index} className="wrap-anywhere">
              {t("estimate.partLine", {
                name: part.name,
                quantity: count.format(part.quantity),
                price: money(part.unitPriceCents),
              })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

type DialogProps = {
  pending: boolean;
  error?: string;
  onClose: () => void;
};

const ProposalDialog = ({
  draft,
  pending,
  error,
  onClose,
  onSave,
}: DialogProps & {
  draft?: Estimate;
  onSave: (input: EstimateInput) => void;
}) => {
  const { t } = useTranslation("work-orders");
  const [minutes, setMinutes] = useState(String(draft?.quote.minutes ?? 60));
  const [parts, setParts] = useState(
    () =>
      draft?.quote.parts.map((part) => ({
        id: crypto.randomUUID(),
        name: part.name,
        quantity: String(part.quantity),
        unitPriceCents: (part.unitPriceCents / 100).toFixed(2),
      })) ?? [],
  );
  const [submitted, setSubmitted] = useState(false);
  const result = estimateFormSchema(t).safeParse({ minutes, parts });
  const issue = (...path: (number | string)[]) =>
    submitted
      ? result.error?.issues.find(
          ({ path: current }) =>
            current.length === path.length &&
            current.every((key, at) => key === path[at]),
        )?.message
      : undefined;

  return (
    <FormDialog
      title={t("estimate.propose")}
      submitLabel={t("estimate.submit")}
      pending={pending}
      onClose={onClose}
      onSubmit={() => {
        setSubmitted(true);
        if (result.success) onSave(result.data);
      }}
    >
      <fieldset disabled={pending} className="space-y-4">
        <FormField
          label={t("estimate.totalMinutes")}
          value={minutes}
          inputMode="numeric"
          error={issue("minutes")}
          onChange={(event) => setMinutes(event.currentTarget.value)}
        />
        {parts.map((part, index) => {
          const update = (
            key: "name" | "quantity" | "unitPriceCents",
            value: string,
          ) =>
            setParts((items) =>
              items.map((item) =>
                item.id === part.id ? { ...item, [key]: value } : item,
              ),
            );
          return (
            <fieldset
              key={part.id}
              className="grid gap-3 rounded-lg border border-brand-border p-3"
            >
              <legend className="px-1 text-sm font-medium">
                {t("estimate.partNumber", { number: index + 1 })}
              </legend>
              <FormField
                label={t("detail.part")}
                maxLength={160}
                value={part.name}
                error={issue("parts", index, "name")}
                onChange={(event) => update("name", event.currentTarget.value)}
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <FormField
                  label={t("detail.quantity")}
                  inputMode="numeric"
                  value={part.quantity}
                  error={issue("parts", index, "quantity")}
                  onChange={(event) =>
                    update("quantity", event.currentTarget.value)
                  }
                />
                <FormField
                  label={t("estimate.partPrice")}
                  inputMode="decimal"
                  value={part.unitPriceCents}
                  error={issue("parts", index, "unitPriceCents")}
                  onChange={(event) =>
                    update("unitPriceCents", event.currentTarget.value)
                  }
                />
              </div>
              <Button
                size="sm"
                variant="secondary"
                className="justify-self-start"
                onClick={() =>
                  setParts((items) =>
                    items.filter((item) => item.id !== part.id),
                  )
                }
              >
                {t("estimate.removePart", { number: index + 1 })}
              </Button>
            </fieldset>
          );
        })}
        <Button
          size="sm"
          variant="secondary"
          disabled={parts.length >= 100}
          onClick={() =>
            setParts((items) => [
              ...items,
              {
                id: crypto.randomUUID(),
                name: "",
                quantity: "1",
                unitPriceCents: "",
              },
            ])
          }
        >
          {t("detail.action.parts")}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </fieldset>
    </FormDialog>
  );
};

const ReviewDialog = ({
  estimate,
  decision,
  pending,
  error,
  onClose,
  onSave,
}: DialogProps & {
  estimate: Estimate;
  decision: EstimateDecision;
  onSave: (reason?: string) => void;
}) => {
  const { t } = useTranslation("work-orders");
  const [reason, setReason] = useState("");
  return (
    <FormDialog
      title={t(`estimate.review.${decision}`, { revision: estimate.revision })}
      submitLabel={t(`estimate.confirm.${decision}`)}
      submitVariant={decision === "reject" ? "danger" : "primary"}
      pending={pending}
      disabled={reason.trim().length > 1000}
      onClose={onClose}
      onSubmit={() => onSave(reason.trim() || undefined)}
    >
      <div className="space-y-4">
        <EstimateBreakdown cost={estimate.quote} />
        {decision === "reject" && (
          <TextareaField
            label={t("estimate.reason")}
            maxLength={1000}
            value={reason}
            disabled={pending}
            onChange={(event) => setReason(event.currentTarget.value)}
          />
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    </FormDialog>
  );
};

type EstimateDialog =
  | { type: "propose"; draft?: Estimate }
  | { type: "review"; estimate: Estimate; decision: EstimateDecision };

export const WorkOrderEstimate = ({
  order,
  user,
}: {
  order: WorkOrder;
  user: CurrentUser;
}) => {
  const { t } = useTranslation("work-orders");
  const { t: common } = useTranslation("common");
  const toast = useToast();
  const [dialog, setDialog] = useState<EstimateDialog>();
  const query = useEstimate(order.id, user.userId);
  const save = useChangeEstimate(order.id, user.userId);
  const { propose, review } = estimatePermissions(order, user);
  const { visit, estimate, charges } = query.data ?? {};
  const error = save.error && t(errorMessage(save.error));
  const canEdit =
    visit?.state === "reserved" &&
    order.status !== "confirmed" &&
    order.status !== "cancelled";
  const open = (next: EstimateDialog) => {
    save.reset();
    setDialog(next);
  };
  const close = () => {
    save.reset();
    setDialog(undefined);
  };
  const submit = (action: Parameters<typeof save.mutate>[0]) => {
    if (save.isPending) return;
    save.mutate(action, {
      onSuccess: () => {
        close();
        toast({ message: t("estimate.saved"), tone: "success" });
      },
      onError: (failure) => {
        if (
          !("input" in action) &&
          failure instanceof ApiError &&
          failure.statusCode === 409
        )
          setDialog(undefined);
      },
    });
  };
  return (
    <section
      aria-label={t("estimate.title")}
      className="space-y-4 rounded-xl border border-brand-border bg-brand-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t("estimate.title")}</h2>
        {estimate && (
          <StatusBadge
            tone={estimate.state === "approved" ? "success" : "warning"}
          >
            {t(`estimate.state.${estimate.state}`)}
          </StatusBadge>
        )}
      </div>
      {query.isPending && (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Spinner /> {common("table.loading")}
        </p>
      )}
      {query.isError && (
        <LoadError
          message={t("estimate.errors.load")}
          onRetry={() => void query.refetch()}
        />
      )}
      {query.isSuccess && (
        <>
          {visit && (
            <p className="text-sm">
              {t(
                visit.included
                  ? "estimate.visitIncluded"
                  : "estimate.visitExtra",
              )}
            </p>
          )}
          {estimate ? (
            <>
              <h3 className="font-semibold">
                {t("estimate.revision", { revision: estimate.revision })}
              </h3>
              <EstimateBreakdown cost={estimate.quote} />
              {estimate.reason && (
                <p className="text-sm whitespace-pre-wrap wrap-anywhere">
                  {t("estimate.refusal", { reason: estimate.reason })}
                </p>
              )}
            </>
          ) : (
            <p className="text-sm">
              {t(!visit && propose ? "estimate.acceptVisit" : "estimate.empty")}
            </p>
          )}
          {charges && (
            <section className="space-y-2 border-t border-brand-border pt-4">
              <h3 className="font-semibold">{t("estimate.finalCharges")}</h3>
              <EstimateBreakdown cost={charges} />
            </section>
          )}
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              {propose && (
                <Button
                  size="sm"
                  onClick={() =>
                    open({ type: "propose", draft: estimate ?? undefined })
                  }
                >
                  {t(estimate ? "estimate.revise" : "estimate.propose")}
                </Button>
              )}
              {review && estimate?.state === "pending" && (
                <>
                  <Button
                    size="sm"
                    onClick={() =>
                      open({ type: "review", estimate, decision: "approve" })
                    }
                  >
                    {t("estimate.approve")}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      open({ type: "review", estimate, decision: "reject" })
                    }
                  >
                    {t("estimate.reject")}
                  </Button>
                </>
              )}
            </div>
          )}
        </>
      )}
      {error && !dialog && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {dialog?.type === "propose" && (
        <ProposalDialog
          draft={dialog.draft}
          pending={save.isPending}
          error={error ?? undefined}
          onClose={close}
          onSave={(input) => submit({ input })}
        />
      )}
      {dialog?.type === "review" && (
        <ReviewDialog
          estimate={dialog.estimate}
          decision={dialog.decision}
          pending={save.isPending}
          error={error ?? undefined}
          onClose={close}
          onSave={(reason) =>
            submit({
              revision: dialog.estimate.revision,
              decision: dialog.decision,
              reason,
            })
          }
        />
      )}
    </section>
  );
};
