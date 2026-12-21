import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  cashPermissionSchema,
  cashPreviewSchema,
  cashSettlementSchema,
  correctionSchema,
  invoiceDetailsSchema,
  invoicePageSchema,
  paymentInvoiceSchema,
  subscriptionSchema,
  type CashPayment,
  type CashPeriods,
} from "@/features/billing/billing-model";
import { clientsKey } from "@/features/clients/api/use-clients";
import type { TestPaymentOutcome } from "@/features/registration/checkout-model";
import { identityApi, identityJson, parseApiResponse } from "@/lib/api-client";
import { listPageSize } from "@/lib/page-schema";

export const billingKey = ["billing"] as const;
type InvoiceScope = { organizationId: string } | { subscriptionId: string };

export const useInvoices = (
  scope: InvoiceScope,
  page = 1,
  pageSize = listPageSize,
) =>
  useQuery({
    queryKey: [...billingKey, "invoices", scope, page, pageSize],
    queryFn: async ({ signal }) => {
      const search = new URLSearchParams({
        ...scope,
        page: String(page),
        pageSize: String(pageSize),
      });
      return parseApiResponse(
        invoicePageSchema,
        await identityApi("invoices?" + search.toString(), {
          signal,
          cache: "no-store",
        }),
      );
    },
  });

export const useInvoice = (id: string) =>
  useQuery({
    queryKey: [...billingKey, "invoice", id],
    queryFn: async ({ signal }) =>
      parseApiResponse(
        invoiceDetailsSchema,
        await identityApi("invoices/" + id, { signal, cache: "no-store" }),
      ),
  });

export const useSubscription = (id: string) =>
  useQuery({
    queryKey: [...billingKey, "subscription", id],
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    queryFn: async ({ signal }) =>
      parseApiResponse(
        subscriptionSchema,
        await identityApi("subscriptions/" + id, { signal, cache: "no-store" }),
      ),
  });

const useRefreshBilling = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: billingKey });
};

type PaymentAction =
  | { invoiceId: string; testOutcome?: TestPaymentOutcome }
  | {
      subscriptionId: string;
      renewalOn: string;
      testOutcome?: TestPaymentOutcome;
    };

export const useBillingPayment = () => {
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: async (action: PaymentAction) => {
      const { testOutcome } = action;
      const body =
        "invoiceId" in action
          ? await identityJson(
              "invoices/" + action.invoiceId + "/retry",
              "POST",
              { testOutcome },
            )
          : await identityJson(
              "subscriptions/" + action.subscriptionId + "/renew",
              "POST",
              {
                renewalOn: action.renewalOn,
                testOutcome,
              },
            );
      return parseApiResponse(paymentInvoiceSchema, body);
    },
    onSettled: refresh,
  });
};

export const useCancelSubscription = (id: string) => {
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: async () =>
      parseApiResponse(
        subscriptionSchema,
        await identityJson(
          "subscriptions/" + id + "/cancel-at-term-end",
          "POST",
        ),
      ),
    onSettled: refresh,
  });
};

export const useCashPreview = (id: string) =>
  useMutation({
    mutationFn: async (body: CashPeriods) =>
      parseApiResponse(
        cashPreviewSchema,
        await identityJson(
          "subscriptions/" + id + "/cash/preview",
          "POST",
          body,
        ),
      ),
  });

export const useRecordCash = (id: string) => {
  const queryClient = useQueryClient();
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: async (body: CashPayment) =>
      parseApiResponse(
        cashSettlementSchema,
        await identityJson("subscriptions/" + id + "/cash", "POST", body),
        201,
      ),
    onSuccess: () =>
      Promise.all([
        refresh(),
        queryClient.invalidateQueries({ queryKey: clientsKey }),
        queryClient.invalidateQueries({ queryKey: ["registrations"] }),
      ]),
  });
};

export const useCashCorrection = (id: string) => {
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: async (body: { deltaCents: number; reason: string }) =>
      parseApiResponse(
        correctionSchema,
        await identityJson(
          "invoices/" + id + "/cash-corrections",
          "POST",
          body,
        ),
        201,
      ),
    onSuccess: refresh,
  });
};

export const useRecordCashPermission = () =>
  useMutation({
    mutationFn: async ({
      userId,
      granted,
    }: {
      userId: string;
      granted: boolean;
    }) =>
      parseApiResponse(
        cashPermissionSchema,
        await identityJson(
          "users/" + userId + "/permissions/record-cash",
          "PATCH",
          { granted },
        ),
      ),
  });

export const useReceiptDownload = () =>
  useMutation({
    mutationFn: async ({
      invoiceId,
      receiptId,
    }: {
      invoiceId: string;
      receiptId: string;
    }) => {
      const pdf = await identityApi("invoices/" + invoiceId + "/receipt.pdf", {
        cache: "no-store",
        readResponse: (response) => {
          if (
            response.headers.get("Content-Type")?.split(";")[0] !==
            "application/pdf"
          ) {
            throw new Error("Expected a PDF receipt");
          }
          return response.blob();
        },
      });
      const url = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      link.href = url;
      link.download = "receipt-" + receiptId + ".pdf";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    },
  });
