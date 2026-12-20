import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { Dialog } from "@/components/molecules/dialog";
import { LoadError } from "@/components/molecules/load-error";
import {
  useInbox,
  useReadNotifications,
  useUnreadNotifications,
} from "@/features/notifications/api/use-inbox";
import { orderDateFormatter } from "@/features/work-orders/work-order-model";

const notificationLink = (href?: string | null) => {
  if (href === "work-orders") return { to: "/work-orders" } as const;
  if (href === "admin/registrations")
    return { to: "/admin/registrations" } as const;
  if (href === "client/billing") return { to: "/client/billing" } as const;
  const id = z.uuid().safeParse(href?.split("/").at(-1)).data;
  if (id && href === `work-orders/${id}`) {
    return { to: "/work-orders/$id", params: { id } } as const;
  }
  if (id && href === `admin/clients/${id}`) {
    return { to: "/admin/clients/$id", params: { id } } as const;
  }
};

export const NotificationInbox = ({ userId }: { userId: string }) => {
  const { t, i18n } = useTranslation("common");
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const unread = useUnreadNotifications(userId);
  const inbox = useInbox(userId, page, open);
  const markRead = useReadNotifications(userId);
  const count = unread.isError ? 0 : (unread.data?.unreadCount ?? 0);
  const date = orderDateFormatter(i18n.resolvedLanguage);
  const close = () => setOpen(false);

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        className="shrink-0"
        aria-haspopup="dialog"
        aria-label={count ? t("inbox.unread", { count }) : t("inbox.title")}
        onClick={() => {
          setPage(1);
          markRead.reset();
          setOpen(true);
        }}
      >
        {t("inbox.title")}
        {count > 0 && <span aria-hidden="true">{count}</span>}
      </Button>
      {open && (
        <Dialog
          open={open}
          title={t("inbox.title")}
          placement="right"
          onClose={close}
        >
          {markRead.isError && (
            <p role="alert" className="mb-3 text-sm text-red-700">
              {t("inbox.readError")}
            </p>
          )}
          {inbox.isPending ? (
            <p role="status" className="flex items-center gap-2 text-sm">
              <Spinner />
              {t("table.loading")}
            </p>
          ) : inbox.isError ? (
            <LoadError
              message={t("inbox.loadError")}
              onRetry={() => void inbox.refetch()}
            />
          ) : inbox.data.data.length ? (
            <div className="space-y-4">
              {(count > 0 || inbox.data.data.some(({ readAt }) => !readAt)) && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={markRead.isPending}
                  loading={
                    markRead.isPending && markRead.variables === undefined
                  }
                  onClick={() => markRead.mutate(undefined)}
                >
                  {t("inbox.readAll")}
                </Button>
              )}
              <ul className="divide-y divide-brand-border">
                {inbox.data.data.map(
                  ({ id, title, message, href, createdAt, readAt }) => {
                    const link = notificationLink(href);
                    return (
                      <li key={id} className="space-y-2 py-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="text-sm font-semibold">{title}</h3>
                          <time
                            dateTime={createdAt}
                            className="shrink-0 text-xs text-slate-600"
                          >
                            {date.format(new Date(createdAt))}
                          </time>
                        </div>
                        <p className="text-sm wrap-anywhere">{message}</p>
                        <div className="flex flex-wrap items-center gap-3">
                          {link && (
                            <Link
                              {...link}
                              className="rounded-sm text-sm font-medium text-brand-accent-text underline underline-offset-4 focus-visible:outline-2"
                              onClick={close}
                            >
                              {t("inbox.open")}
                            </Link>
                          )}
                          {!readAt && (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={markRead.isPending}
                              loading={
                                markRead.isPending && markRead.variables === id
                              }
                              onClick={() => markRead.mutate(id)}
                            >
                              {t("inbox.read")}
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  },
                )}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-slate-600">{t("inbox.empty")}</p>
          )}
          {inbox.data && (page > 1 || inbox.data.meta.totalPages > 1) && (
            <div className="mt-4 flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                {t("table.previous")}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= inbox.data.meta.totalPages}
                onClick={() => setPage(page + 1)}
              >
                {t("table.next")}
              </Button>
            </div>
          )}
        </Dialog>
      )}
    </>
  );
};
