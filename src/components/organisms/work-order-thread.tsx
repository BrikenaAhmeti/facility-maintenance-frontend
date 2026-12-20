import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { LoadError } from "@/components/molecules/load-error";
import { TextareaField } from "@/components/molecules/textarea-field";
import {
  usePostWorkOrderMessage,
  useWorkOrderMessages,
} from "@/features/work-orders/api/use-work-order-messages";
import {
  maxWorkOrderMessageLength,
  orderDateFormatter,
  workOrderReplyText,
} from "@/features/work-orders/work-order-model";
import { ApiError } from "@/lib/api-client";
import { useFormValidation } from "@/lib/use-form-validation";

export const WorkOrderThread = ({
  orderId,
  userId,
  personName,
}: {
  orderId: string;
  userId: string;
  personName: (id: string) => string;
}) => {
  const { t, i18n } = useTranslation("work-orders");
  const { t: common } = useTranslation("common");
  const [page, setPage] = useState(1);
  const messages = useWorkOrderMessages(userId, orderId, page);
  const post = usePostWorkOrderMessage(userId, orderId);
  const attempt = useRef<{ clientMessageId: string; text: string }>(null);
  const sending = useRef(false);
  const form = useFormValidation(
    z.object({ text: workOrderReplyText(t("messages.invalid")) }),
    { text: "" },
  );
  const date = orderDateFormatter(i18n.resolvedLanguage);

  const submit = async () => {
    if (sending.current) return;
    const result = form.validate();
    if (!result.success) return;
    const { text } = result.data;
    if (attempt.current?.text !== text) {
      attempt.current = { text, clientMessageId: crypto.randomUUID() };
    }
    sending.current = true;
    try {
      await post.mutateAsync(attempt.current);
      attempt.current = null;
      form.reset({ text: "" });
      setPage(1);
    } catch {
      return;
    } finally {
      sending.current = false;
    }
  };

  const forbidden =
    messages.error instanceof ApiError &&
    [403, 404].includes(messages.error.statusCode);
  if (forbidden) return null;

  return (
    <section className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="text-lg font-semibold tracking-tight">
        {t("messages.title")}
      </h2>
      {messages.isPending ? (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Spinner />
          {common("table.loading")}
        </p>
      ) : messages.isError ? (
        <LoadError
          message={t("messages.loadError")}
          onRetry={() => void messages.refetch()}
        />
      ) : (
        <>
          {messages.data.data.length ? (
            <ol className="space-y-3" aria-live="polite">
              {[...messages.data.data]
                .reverse()
                .map(({ id, authorId, text, createdAt }) => (
                  <li key={id} className="rounded-lg bg-slate-50 p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs text-slate-600">
                      <span className="font-semibold">
                        {personName(authorId)}
                      </span>
                      <time dateTime={createdAt}>
                        {date.format(new Date(createdAt))}
                      </time>
                    </div>
                    <p className="mt-1 text-sm wrap-anywhere whitespace-pre-wrap">
                      {text}
                    </p>
                  </li>
                ))}
            </ol>
          ) : (
            <p className="text-sm text-slate-600">{t("messages.empty")}</p>
          )}
          {(page > 1 || messages.data.meta.totalPages > 1) && (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                {t("messages.newer")}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= messages.data.meta.totalPages}
                onClick={() => setPage(page + 1)}
              >
                {t("messages.older")}
              </Button>
            </div>
          )}
          <form
            noValidate
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <TextareaField
              label={t("messages.reply")}
              rows={3}
              maxLength={maxWorkOrderMessageLength}
              required
              disabled={post.isPending}
              {...form.field("text")}
            />
            {post.isError && (
              <p role="alert" className="text-sm text-red-700">
                {t("messages.sendError")}
              </p>
            )}
            <Button type="submit" size="sm" loading={post.isPending}>
              {t("messages.send")}
            </Button>
          </form>
        </>
      )}
    </section>
  );
};
