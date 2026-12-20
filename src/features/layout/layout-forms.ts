import type { TFunction } from "i18next";
import { z } from "zod";
import {
  canMoveLayoutNode,
  nodeTypes,
  type LayoutNode,
} from "@/features/layout/layout-model";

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
  nodeNameForm(t).extend({
    city: textField(120, t("errors.city")),
    address: textField(500, t("errors.address")),
  });

export const childNodeForm = (t: TFunction<"layout">) =>
  nodeNameForm(t).extend({
    type: z.enum(nodeTypes, { error: t("errors.type") }),
  });

export const rootDestination = "root";

export const moveNodeForm = (
  t: TFunction<"layout">,
  nodes: LayoutNode[],
  node: LayoutNode,
) =>
  z.object({
    destination: z
      .string()
      .refine(
        (id) =>
          canMoveLayoutNode(nodes, node, id === rootDestination ? null : id),
        t("errors.destination"),
      )
      .transform((id) => (id === rootDestination ? null : id)),
  });

export const residentForm = (t: TFunction<"layout">, availableIds: string[]) =>
  z.object({
    userId: z
      .string()
      .refine((id) => availableIds.includes(id), t("residents.chooseUser")),
  });
