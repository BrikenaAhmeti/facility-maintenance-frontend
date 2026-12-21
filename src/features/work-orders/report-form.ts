import type { TFunction } from "i18next";
import { z } from "zod";
import { itemId } from "@/features/items/item-model";
import { layoutNodeId } from "@/features/layout/layout-model";
import { workOrderPriorities } from "@/features/work-orders/work-order-model";

export const reportFormSchema = (
  t: TFunction<"work-orders">,
  existingTarget?: { itemId?: string; nodeId?: string },
) => {
  const fields = {
    title: z
      .string()
      .trim()
      .min(1, t("report.errors.title"))
      .max(160, t("report.errors.title")),
    description: z
      .string()
      .trim()
      .min(1, t("report.errors.description"))
      .max(5000, t("report.errors.description")),
    priority: z.enum(workOrderPriorities, {
      error: t("report.errors.priority"),
    }),
  };
  return z
    .discriminatedUnion("target", [
      z.object({
        target: z.literal("item"),
        itemId: z
          .string()
          .refine(
            (value) =>
              itemId.safeParse(value).success ||
              value === existingTarget?.itemId,
            t("report.errors.item"),
          ),
        ...fields,
      }),
      z.object({
        target: z.literal("place"),
        nodeId: z
          .string()
          .refine(
            (value) =>
              layoutNodeId.safeParse(value).success ||
              value === existingTarget?.nodeId,
            t("report.errors.place"),
          ),
        category: z
          .string()
          .trim()
          .min(1, t("report.errors.category"))
          .max(128, t("report.errors.category")),
        ...fields,
      }),
    ])
    .transform((value) => ({
      ...(value.target === "item"
        ? { itemId: value.itemId }
        : { nodeId: value.nodeId, category: value.category }),
      title: value.title,
      description: value.description,
      priority: value.priority,
    }));
};

export type ReportInput = z.output<ReturnType<typeof reportFormSchema>>;

export const maxReportPhotos = 5;
const maxPhotoBytes = 5 * 1024 * 1024;
const imageTypes = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/heic",
  "image/heif",
];
const imageExtension = /\.(?:jpe?g|png|gif|webp|avif|heic|heif)$/i;
export const reportPhotoAccept = [...imageTypes, ".heic", ".heif"].join(",");

const photosSchema = z
  .array(
    z
      .file()
      .min(1)
      .max(maxPhotoBytes)
      .refine(
        (file) =>
          imageTypes.includes(file.type) ||
          (!file.type && imageExtension.test(file.name)),
      ),
  )
  .max(maxReportPhotos);

export const reportPhotosError = (files: File[]) => {
  const issue = photosSchema.safeParse(files).error?.issues[0];
  if (!issue) return;
  if (!issue.path.length) return "count";
  return issue.code === "too_big" || issue.code === "too_small"
    ? "size"
    : "type";
};
