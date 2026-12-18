import type { TFunction } from "i18next";
import { z } from "zod";
import { itemId } from "@/features/items/item-model";
import { workOrderPriorities } from "@/features/work-orders/work-order-model";

export const reportFormSchema = (t: TFunction<"work-orders">) =>
  z.object({
    itemId: z
      .string()
      .refine(
        (value) => itemId.safeParse(value).success,
        t("report.errors.item"),
      ),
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
  });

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
