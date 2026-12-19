import { useMutation, useQuery } from "@tanstack/react-query";
import { recoverySchema } from "@/features/billing/billing-model";
import type { TestPaymentOutcome } from "@/features/registration/checkout-model";
import { ApiError, identityApi, parseApiResponse } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";

export const useRequestBillingRecovery = () =>
  useMutation({
    mutationFn: (email: string) =>
      identityApi<void>("subscription-recovery/request", {
        auth: false,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      }),
  });

export const useBillingRecovery = (id: string, token: string) => {
  const path = "subscription-recovery/" + id;
  const auth = { auth: false, headers: { Authorization: "Bearer " + token } };
  const status = useQuery({
    queryKey: ["billing-recovery", id],
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    queryFn: async ({ signal }) => {
      const result = parseApiResponse(
        recoverySchema,
        await identityApi(path, { ...auth, signal, cache: "no-store" }),
      );
      if (result.subscriptionId !== id)
        throw new ApiError(
          200,
          "INVALID_RESPONSE",
          i18n.t("api.invalidResponse"),
        );
      return result;
    },
  });
  const checkout = useMutation({
    mutationFn: async (testOutcome?: TestPaymentOutcome) => {
      await identityApi(path + "/checkout", {
        ...auth,
        method: "POST",
        headers: { ...auth.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ testOutcome }),
      });
    },
    onSettled: () => status.refetch(),
  });
  return { status, checkout };
};
