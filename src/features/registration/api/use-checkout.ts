import { useQuery } from "@tanstack/react-query";
import { useAuthAction } from "@/features/auth/api/use-auth-action";
import { ApiError, identityApi, parseApiResponse } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import {
  checkoutSchema,
  type CheckoutSession,
  type TestPaymentOutcome,
} from "../checkout-model";

export const isCheckoutCredentialError = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === "CHECKOUT_CREDENTIAL_INVALID" ||
    error.code === "CHECKOUT_CREDENTIAL_EXPIRED");

export const useCheckout = (requestId: string, session?: CheckoutSession) => {
  const authorization = session && {
    Authorization: "Bearer " + session.checkoutCredential,
  };
  const status = useQuery({
    queryKey: ["checkout", requestId],
    enabled: Boolean(session),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    queryFn: async ({ signal }) => {
      const checkout = parseApiResponse(
        checkoutSchema,
        await identityApi("checkout/" + requestId, {
          auth: false,
          headers: authorization,
          signal,
        }),
      );
      if (checkout.registrationRequestId !== requestId)
        throw new ApiError(
          200,
          "INVALID_RESPONSE",
          i18n.t("api.invalidResponse"),
        );
      return checkout;
    },
  });

  const action = useAuthAction(async (testOutcome?: TestPaymentOutcome) => {
    if (!authorization) return;

    try {
      await identityApi("checkout", {
        auth: false,
        method: "POST",
        headers: { ...authorization, "Content-Type": "application/json" },
        body: JSON.stringify({ registrationRequestId: requestId, testOutcome }),
      });
    } finally {
      await status.refetch();
    }
  });

  return { status, action };
};
