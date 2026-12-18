import { z } from "zod";

export const nodeTypes = [
  "location",
  "building",
  "floor",
  "room",
  "area",
  "unit",
] as const;

const nodeSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/i),
  type: z.enum(nodeTypes),
  name: z.string(),
  address: z.string().nullable(),
});

type Node = z.output<typeof nodeSchema>;

export type LayoutNode = Node & { children: LayoutNode[] };

const branchSchema: z.ZodType<LayoutNode> = nodeSchema.extend({
  children: z.lazy(() => z.array(branchSchema)),
});

export const layoutTreeSchema = z.array(branchSchema);
