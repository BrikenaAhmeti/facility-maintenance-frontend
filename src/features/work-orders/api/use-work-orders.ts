import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { ReportInput } from "@/features/work-orders/report-form";
import {
  reportedWorkOrderSchema,
  workOrderSchema,
  type ReportedWorkOrder,
} from "@/features/work-orders/work-order-model";
import { ApiError, maintenanceApi, parseApiResponse } from "@/lib/api-client";

export const useWorkOrder = (id: string) =>
  useQuery({
    queryKey: ["work-orders", id],
    queryFn: async ({ signal }) =>
      parseApiResponse(
        workOrderSchema,
        await maintenanceApi(`work-orders/${id}`, { signal }),
      ),
  });

type ReportAttempt = { body: string; key: string };

const createKey = () =>
  crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

export const useReportWorkOrder = () => {
  const [result, setResult] = useState<{
    order: ReportedWorkOrder;
    failedPhotos: File[];
  }>();
  const attempt = useRef<ReportAttempt | null>(null);
  const operation = useRef<AbortController | null>(null);
  useEffect(() => () => operation.current?.abort(), []);

  const create = useMutation({
    mutationFn: async ({
      body,
      key,
      signal,
    }: ReportAttempt & { signal: AbortSignal }) =>
      parseApiResponse(
        reportedWorkOrderSchema,
        await maintenanceApi("work-orders", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": key,
          },
          body,
          signal,
        }),
      ),
  });
  const upload = useMutation({
    mutationFn: async ({
      id,
      files,
      signal,
    }: {
      id: string;
      files: File[];
      signal: AbortSignal;
    }) => {
      const outcomes = await Promise.allSettled(
        files.map(async (file) => {
          const form = new FormData();
          form.set("kind", "report");
          form.set("file", file);
          await maintenanceApi(`work-orders/${id}/attachments`, {
            method: "POST",
            body: form,
            signal,
          });
        }),
      );
      return files.filter((_, index) => outcomes[index].status === "rejected");
    },
  });

  const uploadPhotos = async (
    order: ReportedWorkOrder,
    files: File[],
    signal: AbortSignal,
  ) => {
    if (signal.aborted) return;
    const failedPhotos = files.length
      ? await upload.mutateAsync({ id: order.id, files, signal })
      : [];
    if (!signal.aborted) setResult({ order, failedPhotos });
  };

  const submit = async (input: ReportInput, files: File[]) => {
    if (operation.current || result) return;
    const body = JSON.stringify(input);
    const key =
      attempt.current?.body === body ? attempt.current.key : createKey();
    attempt.current = { body, key };
    const controller = new AbortController();
    operation.current = controller;

    try {
      const order = await create.mutateAsync({
        body,
        key,
        signal: controller.signal,
      });
      await uploadPhotos(order, files, controller.signal);
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.statusCode >= 400 &&
        error.statusCode < 500
      ) {
        attempt.current = null;
      }
    } finally {
      operation.current = null;
    }
  };

  const retryPhotos = async () => {
    if (operation.current || !result?.failedPhotos.length) return;
    const controller = new AbortController();
    operation.current = controller;
    try {
      await uploadPhotos(result.order, result.failedPhotos, controller.signal);
    } finally {
      operation.current = null;
    }
  };

  const reset = () => {
    attempt.current = null;
    setResult(undefined);
    create.reset();
    upload.reset();
  };

  return {
    result,
    creating: create.isPending,
    uploading: upload.isPending,
    error: create.error,
    clearError: create.reset,
    submit,
    retryPhotos,
    reset,
  };
};
