import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { workOrderParams } from "@/features/work-orders/api/use-work-orders";
import {
  matchesWorkOrderAttention,
  type WorkOrderAttention,
  type WorkOrderFilters,
} from "@/features/work-orders/work-order-list";
import {
  workOrderPriorities,
  workOrderStatuses,
} from "@/features/work-orders/work-order-model";
import { maintenanceApi } from "@/lib/api-client";
import { downloadFile, readDownload } from "@/lib/download-file";

const attentionFields = z.object({
  status: z.enum(workOrderStatuses),
  priority: z.enum(workOrderPriorities),
  dueAt: z.iso.datetime({ offset: true }),
});

const filterAttentionCsv = async (
  file: Blob,
  attention: WorkOrderAttention,
  matchedAt: number,
) => {
  const { parse } = await import("csv-parse/browser/esm/sync");
  const csv = await file.text();
  const header = csv.match(/^[^\r\n]+/)?.[0];
  if (!header) throw new Error("Invalid work order CSV columns");
  const rows = parse<{ record: Record<string, string>; raw: string }>(csv, {
    columns: true,
    bom: true,
    raw: true,
  });

  const matches = rows.filter(({ record }) =>
    matchesWorkOrderAttention(
      attentionFields.parse(record),
      attention,
      matchedAt,
    ),
  );
  const content = matches
    .map(({ raw }) => raw.replace(/(?:\r\n?|\n)$/, "") + "\r\n")
    .join("");
  return new Blob(["\uFEFF", header, "\r\n", content], { type: file.type });
};

export const useWorkOrderPdf = () =>
  useMutation({
    mutationFn: async ({ id, number }: { id: string; number: string }) => {
      const file = await maintenanceApi(`work-orders/${id}/pdf`, {
        cache: "no-store",
        readResponse: readDownload("application/pdf"),
      });
      downloadFile(file, number.replace(/[^a-z0-9_-]/gi, "_") + ".pdf");
    },
  });

export const useWorkOrderCsv = () =>
  useMutation({
    mutationFn: async ({
      filters,
      attention,
      matchedAt,
    }: {
      filters: WorkOrderFilters;
      attention?: WorkOrderAttention;
      matchedAt?: number;
    }) => {
      const query = workOrderParams({
        ...filters,
        page: undefined,
        priority:
          filters.priority ?? (attention === "urgent" ? "urgent" : undefined),
      });
      const file = await maintenanceApi(`work-orders/export.csv?${query}`, {
        cache: "no-store",
        readResponse: async (response) => {
          const csv = await readDownload("text/csv")(response);
          return attention
            ? filterAttentionCsv(csv, attention, matchedAt ?? Date.now())
            : csv;
        },
      });
      downloadFile(file, "work-orders.csv");
    },
  });
