import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { LoadError } from "@/components/molecules/load-error";
import { PriorityBadge } from "@/components/molecules/priority-badge";
import {
  useClaimWorkOrder,
  useWorkOrderOffers,
} from "@/features/work-orders/api/use-work-orders";
import { ApiError } from "@/lib/api-client";

export const WorkOrderOffers = ({ userId }: { userId: string }) => {
  const { t } = useTranslation("work-orders");
  const { t: common } = useTranslation("common");
  const navigate = useNavigate();
  const offers = useWorkOrderOffers(userId);
  const claim = useClaimWorkOrder();
  const unavailable =
    claim.error instanceof ApiError &&
    [404, 409, 422].includes(claim.error.statusCode);

  return (
    <section className="space-y-4 rounded-xl border border-brand-border bg-brand-surface p-4 sm:p-5">
      <h2 className="text-lg font-semibold">{t("offers.title")}</h2>
      {claim.isError && (
        <p role="alert" className="text-sm text-red-700">
          {t(unavailable ? "offers.unavailable" : "offers.claimError")}
        </p>
      )}
      {offers.isPending ? (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Spinner />
          {common("table.loading")}
        </p>
      ) : offers.isError ? (
        <LoadError
          message={t("offers.loadError")}
          onRetry={() => void offers.refetch()}
        />
      ) : offers.data.length ? (
        <ul className="divide-y divide-brand-border">
          {offers.data.map(({ id, number, title, priority }) => (
            <li
              key={id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-sm text-brand-accent-text">{number}</p>
                <p className="font-semibold wrap-anywhere">{title}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <PriorityBadge priority={priority} />
                <Button
                  size="sm"
                  disabled={claim.isPending}
                  loading={claim.isPending && claim.variables === id}
                  aria-label={t("offers.claimOrder", { number })}
                  onClick={() =>
                    claim.mutate(id, {
                      onSuccess: () =>
                        void navigate({
                          to: "/work-orders/$id",
                          params: { id },
                        }),
                    })
                  }
                >
                  {t("offers.claim")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-brand-accent-text">{t("offers.empty")}</p>
      )}
    </section>
  );
};
