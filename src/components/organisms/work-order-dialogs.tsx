import { useState, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { FormDialog } from "@/components/molecules/form-dialog";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { TextareaField } from "@/components/molecules/textarea-field";
import type { Person } from "@/features/people/people-model";
import type { WorkOrderAction } from "@/features/work-orders/api/use-work-orders";
import {
  reportPhotoAccept,
  reportPhotosError,
} from "@/features/work-orders/report-form";
import type { SuggestedTechnician } from "@/features/work-orders/work-order-model";
import { useFormValidation } from "@/lib/use-form-validation";

type DialogProps = {
  pending: boolean;
  error?: string;
  onClose: () => void;
  onSave: (action: WorkOrderAction) => void;
};

const ActionDialog = ({
  error,
  children,
  ...props
}: ComponentProps<typeof FormDialog> & { error?: string }) => (
  <FormDialog {...props}>
    <div className="space-y-3">
      {children}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  </FormDialog>
);

export const AssignTechnicianDialog = ({
  suggestions,
  people,
  assigneeId,
  ...dialog
}: DialogProps & {
  suggestions: SuggestedTechnician[];
  people: Person[];
  assigneeId: string | null;
}) => {
  const { t } = useTranslation("work-orders");
  const suggestedIds = new Set(suggestions.map(({ userId }) => userId));
  const names = new Map(
    people.map(({ userId, fullName }) => [userId, fullName]),
  );
  const message = t("detail.errors.technician");
  const form = useFormValidation(
    z.object({
      assigneeId: z.uuid(message).refine((id) => suggestedIds.has(id), message),
    }),
    {
      assigneeId: assigneeId && suggestedIds.has(assigneeId) ? assigneeId : "",
    },
  );
  const hasOptions = suggestions.length > 0;

  return (
    <ActionDialog
      title={t("detail.assignment.title")}
      submitLabel={t("detail.action.assignment")}
      pending={dialog.pending}
      error={dialog.error}
      onClose={dialog.onClose}
      disabled={!hasOptions}
      onSubmit={() => {
        const result = form.validate();
        if (result.success)
          dialog.onSave({ type: "assignment", ...result.data });
      }}
    >
      {hasOptions ? (
        <SelectField
          label={t("detail.assignment.select")}
          disabled={dialog.pending}
          {...form.field("assigneeId")}
        >
          <option value="">{t("detail.assignment.choose")}</option>
          <optgroup label={t("detail.assignment.suggested")}>
            {suggestions.map(({ userId, openJobs }) => (
              <option key={userId} value={userId}>
                {t("detail.assignment.jobs", {
                  name: names.get(userId) ?? userId,
                  count: openJobs,
                })}
              </option>
            ))}
          </optgroup>
        </SelectField>
      ) : (
        <p className="text-sm text-slate-700">{t("detail.assignment.none")}</p>
      )}
    </ActionDialog>
  );
};

export const WorkOrderReasonDialog = ({
  type,
  ...dialog
}: DialogProps & { type: "reopen" | "cancel" }) => {
  const { t } = useTranslation("work-orders");
  const message = t(`detail.errors.reason.${type}`);
  const form = useFormValidation(
    z.object({ reason: z.string().trim().min(1, message).max(1000, message) }),
    { reason: "" },
  );
  const title = t(`detail.action.${type}`);
  return (
    <ActionDialog
      title={title}
      submitLabel={title}
      submitVariant={type === "cancel" ? "danger" : undefined}
      pending={dialog.pending}
      error={dialog.error}
      onClose={dialog.onClose}
      onSubmit={() => {
        const result = form.validate();
        if (result.success) dialog.onSave({ type, ...result.data });
      }}
    >
      <TextareaField
        label={t(`detail.fields.reason.${type}`)}
        rows={3}
        maxLength={1000}
        required
        disabled={dialog.pending}
        {...form.field("reason")}
      />
    </ActionDialog>
  );
};

const positiveInteger = (message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, message)
    .transform(Number)
    .pipe(z.number().int(message).min(1, message).max(2_147_483_647, message));

export const WorkOrderVisitDialog = (dialog: DialogProps) => {
  const { t } = useTranslation("work-orders");
  const etaError = t("detail.errors.eta");
  const noteError = t("detail.errors.visitNote");
  const minutes = z
    .string()
    .trim()
    .regex(/^\d+$/, etaError)
    .transform(Number)
    .pipe(
      z.number().int(etaError).min(0, etaError).max(2_147_483_647, etaError),
    );
  const form = useFormValidation(
    z
      .object({
        etaMinMinutes: minutes,
        etaMaxMinutes: minutes,
        note: z.string().trim().min(1, noteError).max(1000, noteError),
      })
      .refine(
        ({ etaMinMinutes, etaMaxMinutes }) => etaMaxMinutes >= etaMinMinutes,
        {
          path: ["etaMaxMinutes"],
          message: t("detail.errors.etaRange"),
        },
      ),
    { etaMinMinutes: "", etaMaxMinutes: "", note: "" },
  );
  const title = t("detail.action.en_route");

  return (
    <ActionDialog
      title={title}
      submitLabel={title}
      pending={dialog.pending}
      error={dialog.error}
      onClose={dialog.onClose}
      onSubmit={() => {
        const result = form.validate();
        if (result.success)
          dialog.onSave({ type: "status", status: "en_route", ...result.data });
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <FormField
          label={t("detail.fields.etaMin")}
          inputMode="numeric"
          maxLength={10}
          required
          disabled={dialog.pending}
          {...form.field("etaMinMinutes")}
        />
        <FormField
          label={t("detail.fields.etaMax")}
          inputMode="numeric"
          maxLength={10}
          required
          disabled={dialog.pending}
          {...form.field("etaMaxMinutes")}
        />
      </div>
      <TextareaField
        label={t("detail.fields.visitNote")}
        rows={3}
        maxLength={1000}
        required
        disabled={dialog.pending}
        {...form.field("note")}
      />
    </ActionDialog>
  );
};

export const CompleteWorkOrderDialog = (dialog: DialogProps) => {
  const { t } = useTranslation("work-orders");
  const error = t("detail.errors.workSummary");
  const form = useFormValidation(
    z.object({ workSummary: z.string().trim().min(1, error).max(5000, error) }),
    { workSummary: "" },
  );
  const title = t("detail.action.done");

  return (
    <ActionDialog
      title={title}
      submitLabel={title}
      pending={dialog.pending}
      error={dialog.error}
      onClose={dialog.onClose}
      onSubmit={() => {
        const result = form.validate();
        if (result.success)
          dialog.onSave({ type: "status", status: "done", ...result.data });
      }}
    >
      <TextareaField
        label={t("detail.fields.workSummary")}
        rows={4}
        maxLength={5000}
        required
        disabled={dialog.pending}
        {...form.field("workSummary")}
      />
    </ActionDialog>
  );
};

export const LogTimeDialog = (dialog: DialogProps) => {
  const { t } = useTranslation("work-orders");
  const noteError = t("detail.errors.note");
  const form = useFormValidation(
    z.object({
      minutes: positiveInteger(t("detail.errors.minutes")),
      note: z.string().trim().min(1, noteError).max(5000, noteError),
    }),
    { minutes: "", note: "" },
  );
  const title = t("detail.action.logs");
  return (
    <ActionDialog
      title={title}
      submitLabel={title}
      pending={dialog.pending}
      error={dialog.error}
      onClose={dialog.onClose}
      onSubmit={() => {
        const result = form.validate();
        if (result.success) dialog.onSave({ type: "logs", ...result.data });
      }}
    >
      <FormField
        label={t("detail.fields.minutes")}
        inputMode="numeric"
        maxLength={10}
        required
        disabled={dialog.pending}
        {...form.field("minutes")}
      />
      <TextareaField
        label={t("detail.fields.note")}
        rows={3}
        maxLength={5000}
        required
        disabled={dialog.pending}
        {...form.field("note")}
      />
    </ActionDialog>
  );
};

export const AddPartDialog = (dialog: DialogProps) => {
  const { t } = useTranslation("work-orders");
  const partError = t("detail.errors.part");
  const form = useFormValidation(
    z.object({
      name: z.string().trim().min(1, partError).max(160, partError),
      quantity: positiveInteger(t("detail.errors.quantity")),
      unitPrice: z
        .string()
        .trim()
        .regex(/^\d{1,10}(?:[.,]\d{1,2})?$/, t("detail.errors.unitPrice"))
        .transform((price) => Number(price.replace(",", "."))),
    }),
    { name: "", quantity: "", unitPrice: "" },
  );
  const title = t("detail.action.parts");
  return (
    <ActionDialog
      title={title}
      submitLabel={title}
      pending={dialog.pending}
      error={dialog.error}
      onClose={dialog.onClose}
      onSubmit={() => {
        const result = form.validate();
        if (result.success) dialog.onSave({ type: "parts", ...result.data });
      }}
    >
      <FormField
        label={t("detail.part")}
        maxLength={160}
        required
        disabled={dialog.pending}
        {...form.field("name")}
      />
      <FormField
        label={t("detail.quantity")}
        inputMode="numeric"
        maxLength={10}
        required
        disabled={dialog.pending}
        {...form.field("quantity")}
      />
      <FormField
        label={t("detail.unitPrice")}
        inputMode="decimal"
        maxLength={13}
        required
        disabled={dialog.pending}
        {...form.field("unitPrice")}
      />
    </ActionDialog>
  );
};

const photoKind = z.enum(["before", "after"]);

export const UploadWorkOrderPhotoDialog = (dialog: DialogProps) => {
  const { t } = useTranslation("work-orders");
  const [kind, setKind] = useState<z.output<typeof photoKind>>("before");
  const [file, setFile] = useState<File>();
  const [submitted, setSubmitted] = useState(false);
  const issue = file && reportPhotosError([file]);
  const title = t("detail.action.attachments");
  const error = issue
    ? t(`report.photos.errors.${issue}`)
    : submitted && !file
      ? t("detail.errors.photo")
      : undefined;

  return (
    <ActionDialog
      title={title}
      submitLabel={title}
      pending={dialog.pending}
      error={dialog.error}
      onClose={dialog.onClose}
      onSubmit={() => {
        setSubmitted(true);
        if (file && !issue) dialog.onSave({ type: "attachments", kind, file });
      }}
    >
      <SelectField
        label={t("detail.fields.photoKind")}
        value={kind}
        disabled={dialog.pending}
        onChange={(event) =>
          setKind(photoKind.parse(event.currentTarget.value))
        }
      >
        {photoKind.options.map((value) => (
          <option key={value} value={value}>
            {t(`detail.photoKinds.${value}`)}
          </option>
        ))}
      </SelectField>
      <FormField
        label={t("detail.fields.photo")}
        type="file"
        accept={reportPhotoAccept}
        required
        disabled={dialog.pending}
        error={error}
        onChange={(event) => setFile(event.currentTarget.files?.[0])}
      />
    </ActionDialog>
  );
};
