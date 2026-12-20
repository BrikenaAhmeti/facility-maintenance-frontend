import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { ConfirmDialog } from "@/components/molecules/confirm-dialog";
import {
  AddLayoutChildDialog,
  RenameLayoutNodeForm,
} from "@/components/organisms/layout-node-forms";
import { LayoutNodeSettings } from "@/components/organisms/layout-node-settings";
import { MoveLayoutNodeDialog } from "@/components/organisms/move-layout-node-dialog";
import {
  layoutActionError,
  useLayoutAction,
  type LayoutAction,
} from "@/features/layout/api/use-layout";
import {
  findLayoutPath,
  type LayoutNode,
} from "@/features/layout/layout-model";

type Editor = {
  type: "create" | "rename" | "delete" | "move" | "settings";
  nodeId: string;
};

export const LayoutTree = ({
  nodes,
  clientId,
  activeNodeId,
  onSelectNode,
  readOnly = false,
}: {
  nodes: LayoutNode[];
  clientId: string;
  activeNodeId?: string;
  onSelectNode: (id: string) => void;
  readOnly?: boolean;
}) => {
  const { t } = useTranslation("layout");
  const idPrefix = useId();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        (activeNodeId ? findLayoutPath(nodes, activeNodeId) : undefined)
          ?.slice(0, -1)
          .map(({ id }) => id),
      ),
  );
  const [editor, setEditor] = useState<Editor | null>(null);
  const [draggedId, setDraggedId] = useState<string>();
  const [dropTarget, setDropTarget] = useState<string | null>();
  const [invalidMove, setInvalidMove] = useState(false);
  const renameFocus = useRef<string | null>(null);
  const mutation = useLayoutAction(clientId);
  const selectedPath = editor
    ? findLayoutPath(nodes, editor.nodeId)
    : undefined;
  const selected = selectedPath?.at(-1);
  const dragged = draggedId
    ? findLayoutPath(nodes, draggedId)?.at(-1)
    : undefined;
  const blockedDrops = new Set<string>();
  const blockBranch = (node: LayoutNode) => {
    blockedDrops.add(node.id);
    node.children.forEach(blockBranch);
  };
  if (dragged) blockBranch(dragged);
  const error = mutation.variables
    ? layoutActionError(t, mutation.error, mutation.variables.type)
    : undefined;
  const closeEditor = () => {
    if (editor?.type === "rename") renameFocus.current = editor.nodeId;
    setEditor(null);
  };
  const openEditor = (type: Editor["type"], nodeId: string) => {
    mutation.reset();
    setInvalidMove(false);
    setEditor({ type, nodeId });
  };

  const toggleBranch = (id: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const moveNode = (id: string, parentId: string | null) => {
    if (mutation.isPending) return;
    if (parentId) {
      const destination = findLayoutPath(nodes, parentId) ?? [];
      setExpanded(
        (previous) =>
          new Set([...previous, ...destination.map(({ id }) => id)]),
      );
    }
    mutation.mutate(
      { type: "move", id, parentId },
      { onSuccess: () => setEditor(null) },
    );
  };

  const save = (action: Exclude<LayoutAction, { type: "move" }>) => {
    if (mutation.isPending) return;
    mutation.mutate(action, {
      onSuccess: () => {
        if (action.type === "create" && action.body.parentId) {
          const { parentId } = action.body;
          setExpanded((previous) => new Set(previous).add(parentId));
        }
        if (action.type !== "unit" && action.type !== "coverage") closeEditor();
      },
    });
  };

  const endDrag = () => {
    setDraggedId(undefined);
    setDropTarget(undefined);
  };

  const dropEvents = (parentId: string | null) => {
    if (readOnly || !dragged || mutation.isPending) return {};
    const valid =
      parentId !== dragged.parentId &&
      (parentId === null
        ? Boolean(dragged.address)
        : !blockedDrops.has(parentId));
    return {
      onDragOver: (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = valid ? "move" : "none";
        setDropTarget(valid ? parentId : undefined);
      },
      onDragLeave: (event: DragEvent<HTMLDivElement>) => {
        if (!(
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        ))
          setDropTarget(undefined);
      },
      onDrop: (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        endDrag();
        if (valid) moveNode(dragged.id, parentId);
        else if (parentId !== dragged.parentId) setInvalidMove(true);
      },
    };
  };

  const renderBranches = (
    branches: LayoutNode[],
    groupId?: string,
  ): ReactNode => (
    <ul
      id={groupId}
      className={
        groupId
          ? "ms-4 border-s border-slate-200 ps-2 sm:ms-6 sm:ps-4"
          : undefined
      }
    >
      {branches.map((node) => {
        const { id, name, type, address, city, siteBinding, children } = node;
        const open = expanded.has(id);
        const childGroupId = idPrefix + "-" + id;
        const renaming = editor?.type === "rename" && editor.nodeId === id;

        return (
          <li key={id}>
            <div
              className={`grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-x-2 gap-y-2 rounded-lg px-2 py-3 ${activeNodeId === id || dropTarget === id ? "bg-blue-50" : ""} ${dropTarget === id ? "ring-2 ring-inset ring-blue-600" : ""}`}
              {...dropEvents(id)}
            >
              {children.length > 0 ? (
                <button
                  type="button"
                  aria-label={t(open ? "collapse" : "expand", { name })}
                  aria-expanded={open}
                  aria-controls={open ? childGroupId : undefined}
                  className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700"
                  onClick={() => toggleBranch(id)}
                >
                  <span
                    aria-hidden="true"
                    className={`size-2 border-r-2 border-b-2 ${open ? "rotate-45" : "-rotate-45"}`}
                  />
                </button>
              ) : (
                <span aria-hidden="true" />
              )}
              {renaming ? (
                <RenameLayoutNodeForm
                  node={node}
                  pending={mutation.isPending}
                  error={error}
                  onClose={closeEditor}
                  onSave={(name) => save({ type: "rename", id, name })}
                />
              ) : (
                <>
                  <div className="min-w-0 wrap-anywhere">
                    <button
                      type="button"
                      aria-pressed={activeNodeId === id}
                      draggable={!readOnly && !mutation.isPending}
                      title={readOnly ? undefined : t("dragNode", { name })}
                      className={`rounded-sm text-start font-medium wrap-anywhere text-blue-800 underline underline-offset-4 hover:text-blue-950 focus-visible:outline-2 focus-visible:outline-blue-700 ${readOnly ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"}`}
                      onClick={() => onSelectNode(id)}
                      onDragStart={(event) => {
                        if (readOnly || mutation.isPending) {
                          event.preventDefault();
                          return;
                        }
                        mutation.reset();
                        setInvalidMove(false);
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", id);
                        setDraggedId(id);
                      }}
                      onDragEnd={endDrag}
                    >
                      {name}
                    </button>
                    <p className="text-sm text-slate-600">
                      {t(`types.${type}`)}
                    </p>
                    {address && (
                      <p className="text-sm text-slate-600">
                        <span>{address}</span>
                        {city && <span>{", " + city}</span>}
                      </p>
                    )}
                    {siteBinding === "ambiguous" ||
                    siteBinding === "unmatched" ? (
                      <p className="text-sm text-amber-900">
                        {t(`siteBinding.${siteBinding}`)}
                      </p>
                    ) : null}
                  </div>
                  {!readOnly && (
                    <div className="col-start-2 flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={t("addChildTo", { name })}
                        disabled={mutation.isPending}
                        onClick={() => openEditor("create", id)}
                      >
                        {t("addChild")}
                      </Button>
                      <Button
                        ref={(button) => {
                          if (
                            button &&
                            !button.disabled &&
                            renameFocus.current === id
                          ) {
                            renameFocus.current = null;
                            button.focus();
                          }
                        }}
                        variant="secondary"
                        size="sm"
                        aria-label={t("renameNode", { name })}
                        disabled={mutation.isPending}
                        onClick={() => openEditor("rename", id)}
                      >
                        {t("rename")}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={t("moveNode", { name })}
                        disabled={mutation.isPending}
                        onClick={() => openEditor("move", id)}
                      >
                        {t("move")}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={t("nodeSettings", { name })}
                        disabled={mutation.isPending}
                        onClick={() => openEditor("settings", id)}
                      >
                        {t("settings")}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={t("deleteNode", { name })}
                        disabled={mutation.isPending}
                        onClick={() => openEditor("delete", id)}
                      >
                        {t("delete")}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
            {open &&
              children.length > 0 &&
              renderBranches(children, childGroupId)}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-2 sm:p-3">
      {!editor &&
        (invalidMove || (mutation.variables?.type === "move" && error)) && (
          <p role="alert" className="px-2 py-2 text-sm text-red-700">
            {invalidMove ? t("errors.destination") : error}
          </p>
        )}
      {renderBranches(nodes)}
      {dragged?.parentId && dragged.address && (
        <div
          {...dropEvents(null)}
          className={`mt-2 rounded-lg border border-dashed p-3 text-center text-sm ${dropTarget === null ? "border-blue-600 bg-blue-50" : "border-slate-300"}`}
        >
          {t("dropAtTopLevel")}
        </div>
      )}
      {editor?.type === "create" && selected && (
        <AddLayoutChildDialog
          node={selected}
          pending={mutation.isPending}
          error={error}
          onClose={closeEditor}
          onSave={(child) =>
            save({
              type: "create",
              body: { ...child, parentId: selected.id },
            })
          }
        />
      )}
      {editor?.type === "delete" && selected && (
        <ConfirmDialog
          open
          title={t("confirmDelete", { name: selected.name })}
          description={t("deleteDescription")}
          confirmLabel={t("delete")}
          destructive
          pending={mutation.isPending}
          error={error}
          onCancel={closeEditor}
          onConfirm={() => save({ type: "delete", id: selected.id })}
        />
      )}
      {editor?.type === "move" && selected && (
        <MoveLayoutNodeDialog
          nodes={nodes}
          node={selected}
          pending={mutation.isPending}
          error={error}
          onClose={closeEditor}
          onSave={(parentId) => moveNode(selected.id, parentId)}
        />
      )}
      {editor?.type === "settings" && selected && (
        <LayoutNodeSettings
          clientId={clientId}
          node={selected}
          inheritedCoverage={selectedPath?.at(-2)?.effectiveCovered ?? false}
          pending={mutation.isPending}
          error={error}
          onClose={closeEditor}
          onUnitChange={(isUnit) =>
            save({ type: "unit", id: selected.id, isUnit })
          }
          onCoverageChange={(covered) =>
            save({ type: "coverage", id: selected.id, covered })
          }
        />
      )}
    </div>
  );
};
