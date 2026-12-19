import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { publishedPlansKey } from "@/features/plans/api/use-plans";
import type { Plan } from "@/features/plans/plan-model";
import { ApiError, identityApi, parseApiResponse } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import { quoteSchema, type QuoteInput } from "../registration-quote";

export const useRegistrationQuote = (input: QuoteInput | null) => {
  const queryClient = useQueryClient();
  const body = input ? JSON.stringify(input) : null;
  const planId = input?.planVersionId;
  const [settledBody, setSettledBody] = useState<string | null>(null);
  const [expiredId, setExpiredId] = useState<string>();
  const currentBody = body === settledBody ? body : null;

  useEffect(() => {
    const timer = window.setTimeout(() => setSettledBody(body), 300);
    return () => window.clearTimeout(timer);
  }, [body]);

  const query = useQuery({
    queryKey: ["registration-quote", currentBody],
    enabled: currentBody !== null,
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
    refetchOnReconnect: false,
    queryFn: async ({ signal }) => {
      try {
        const quote = parseApiResponse(
          quoteSchema,
          await identityApi("quotes", {
            method: "POST",
            auth: false,
            headers: { "Content-Type": "application/json" },
            body: currentBody,
            signal,
          }),
          201,
        );
        if (quote.planVersionId !== planId)
          throw new ApiError(
            201,
            "INVALID_RESPONSE",
            i18n.t("api.invalidResponse"),
          );
        return quote;
      } catch (error) {
        if (
          planId &&
          error instanceof ApiError &&
          error.code === "QUOTE_PLAN_NOT_AVAILABLE"
        ) {
          queryClient.setQueriesData<Plan[]>(
            { queryKey: publishedPlansKey },
            (plans) => plans?.filter(({ id }) => id !== planId),
          );
          void queryClient.invalidateQueries({ queryKey: publishedPlansKey });
        }
        throw error;
      }
    },
  });

  const quote = query.data;

  useEffect(() => {
    if (!quote) return;
    const remaining = Math.max(0, Date.parse(quote.expiresAt) - Date.now());
    const timer = window.setTimeout(() => setExpiredId(quote.id), remaining);
    return () => window.clearTimeout(timer);
  }, [quote]);

  return {
    quote,
    error: query.error,
    expired: Boolean(quote && quote.id === expiredId),
    pending: Boolean(
      body && (!currentBody || query.isPending || query.isFetching),
    ),
    refresh: query.refetch,
  };
};
