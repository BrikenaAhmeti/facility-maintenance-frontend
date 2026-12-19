import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, identityApi } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import {
  registrationPageSchema,
  registrationSchema,
  type BillingPeriod,
  type RegistrationStatus,
} from "../registration-model";

type RegistrationFilters = {
  status?: RegistrationStatus;
  page: number;
  pageSize: number;
};
type Review =
  | { decision: "approve"; quoteId?: string; billingPeriod?: BillingPeriod }
  | { decision: "reject"; reason: string };
const registrationsKey = ["registrations"] as const;

const invalidResponse = () => {
  return new ApiError(200, "INVALID_RESPONSE", i18n.t("api.invalidResponse"));
};

export const useRegistrationPage = ({
  status,
  page,
  pageSize,
}: RegistrationFilters) => {
  return useQuery({
    queryKey: [...registrationsKey, "list", status, page, pageSize],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });
      if (status) params.set("status", status);
      const response = registrationPageSchema.safeParse(
        await identityApi("registration-requests?" + params.toString(), {
          signal,
        }),
      );
      if (!response.success) throw invalidResponse();
      return response.data;
    },
  });
};

export const usePendingRegistrationCount = () => {
  return useRegistrationPage({ status: "pending", page: 1, pageSize: 1 }).data
    ?.meta.total;
};

export const useRegistrationDetail = (id: string) => {
  return useQuery({
    queryKey: [...registrationsKey, "detail", id],
    queryFn: async ({ signal }) => {
      const response = registrationSchema.safeParse(
        await identityApi("registration-requests/" + id, { signal }),
      );
      if (!response.success) throw invalidResponse();
      return response.data;
    },
  });
};

export const useReviewRegistration = (id: string) => {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: registrationsKey });
  return useMutation({
    mutationFn: (review: Review) =>
      identityApi("registration-requests/" + id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(review),
      }),
    onSuccess: refresh,
    onError: (error) => {
      if (
        error instanceof ApiError &&
        error.code === "REGISTRATION_NOT_PENDING"
      )
        return refresh();
    },
  });
};
