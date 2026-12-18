import type { TFunction } from "i18next";
import { z } from "zod";
import { nodeTypes } from "@/features/layout/layout-model";

const textField = (max: number, message: string) =>
  z
    .string()
    .trim()
    .refine(
      (value) => value.length > 0 && Array.from(value).length <= max,
      message,
    );

export const nodeNameForm = (t: TFunction<"layout">) =>
  z.object({ name: textField(120, t("errors.name")) });

export const firstLocationForm = (t: TFunction<"layout">) =>
  nodeNameForm(t).extend({ address: textField(500, t("errors.address")) });

export const childNodeForm = (t: TFunction<"layout">) =>
  nodeNameForm(t).extend({
    type: z.enum(nodeTypes, { error: t("errors.type") }),
  });
