import { z } from "zod";

export const nodeTypes = [
  "location",
  "building",
  "floor",
  "room",
  "area",
  "unit",
] as const;

export const layoutNodeId = z.string().regex(/^[a-f0-9]{24}$/i);

const nodeSchema = z.object({
  id: layoutNodeId,
  parentId: z.string().nullable(),
  type: z.enum(nodeTypes),
  name: z.string(),
  address: z.string().nullable(),
  isUnit: z.boolean(),
  covered: z.boolean().nullable(),
  effectiveCovered: z.boolean(),
});

type Node = z.output<typeof nodeSchema>;

export type LayoutNode = Node & { children: LayoutNode[] };

const branchSchema: z.ZodType<LayoutNode> = nodeSchema.extend({
  children: z.lazy(() => z.array(branchSchema)),
});

export const layoutTreeSchema = z.array(branchSchema);
export const layoutPathSchema = z.object({
  path: z.array(z.object({ name: z.string() })).min(1),
});

export type LayoutEdit =
  | { type: "move"; id: string; parentId: string | null }
  | { type: "coverage"; id: string; covered: boolean | null }
  | { type: "unit"; id: string; isUnit: boolean };

export const findLayoutPath = (
  nodes: LayoutNode[],
  id: string,
): LayoutNode[] | undefined => {
  for (const node of nodes) {
    if (node.id === id) return [node];
    const path = findLayoutPath(node.children, id);
    if (path) return [node, ...path];
  }
};

const mapLayout = (
  nodes: LayoutNode[],
  update: (node: LayoutNode) => LayoutNode | null,
): LayoutNode[] =>
  nodes.flatMap((node) => {
    const updated = update({
      ...node,
      children: mapLayout(node.children, update),
    });
    return updated ? [updated] : [];
  });

const applyCoverage = (node: LayoutNode, inherited: boolean): LayoutNode => {
  const effectiveCovered = node.covered ?? inherited;
  return {
    ...node,
    effectiveCovered,
    children: node.children.map((child) =>
      applyCoverage(child, effectiveCovered),
    ),
  };
};

export const applyLayoutEdit = (nodes: LayoutNode[], edit: LayoutEdit) => {
  const path = findLayoutPath(nodes, edit.id);
  const source = path?.at(-1);
  if (!source) return nodes;

  if (edit.type === "move") {
    const { parentId } = edit;
    if (parentId === source.parentId) return nodes;
    const parent = parentId
      ? findLayoutPath(nodes, parentId)?.at(-1)
      : undefined;
    if (parentId && (!parent || findLayoutPath([source], parentId)))
      return nodes;

    const moved = applyCoverage(
      { ...source, parentId },
      parent?.effectiveCovered ?? false,
    );
    const remaining = mapLayout(nodes, (node) => {
      if (node.id === edit.id) return null;
      return node.id === parentId
        ? { ...node, children: [...node.children, moved] }
        : node;
    });
    return parentId ? remaining : [...remaining, moved];
  }

  const updated =
    edit.type === "unit"
      ? { ...source, isUnit: edit.isUnit }
      : applyCoverage(
          { ...source, covered: edit.covered },
          path?.at(-2)?.effectiveCovered ?? false,
        );
  return mapLayout(nodes, (node) => (node.id === edit.id ? updated : node));
};
