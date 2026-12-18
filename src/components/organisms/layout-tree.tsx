import { useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { ConfirmDialog } from "@/components/molecules/confirm-dialog";
import {
  AddLayoutChildDialog,
  RenameLayoutNodeForm,
} from "@/components/organisms/layout-node-forms";
import {
  layoutActionError,
  useLayoutAction,
  type LayoutAction,
} from "@/features/layout/api/use-layout";
import type { LayoutNode } from "@/features/layout/layout-model";

type Editor = { type: LayoutAction["type"]; node: LayoutNode };

export const LayoutTree = ({
  nodes,
  clientId,
}: {
  nodes: LayoutNode[];
  clientId: string;
}) => {
  const { t } = useTranslation("layout");
  const idPrefix = useId();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [editor, setEditor] = useState<Editor | null>(null);
  const renameFocus = useRef<string | null>(null);
  const mutation = useLayoutAction(clientId);
  const error = editor
    ? layoutActionError(t, mutation.error, editor.type)
    : undefined;
  const closeEditor = () => {
    if (editor?.type === "rename") renameFocus.current = editor.node.id;
    setEditor(null);
  };
  const openEditor = (type: Editor["type"], node: LayoutNode) => {
    mutation.reset();
    setEditor({ type, node });
  };

  const toggleBranch = (id: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const save = (action: LayoutAction) => {
    if (mutation.isPending) return;
    mutation.mutate(action, {
      onSuccess: () => {
        if (action.type === "create" && action.body.parentId) {
          const { parentId } = action.body;
          setExpanded((previous) => new Set(previous).add(parentId));
        }
        closeEditor();
      },
    });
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
        const { id, name, type, address, children } = node;
        const open = expanded.has(id);
        const childGroupId = idPrefix + "-" + id;
        const renaming = editor?.type === "rename" && editor.node.id === id;

        return (
          <li key={id}>
            <div className="grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-x-2 gap-y-2 px-2 py-3 lg:grid-cols-[2rem_minmax(0,1fr)_auto] lg:items-center">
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
                    <p className="font-medium">{name}</p>
                    <p className="text-sm text-slate-600">
                      {t(`types.${type}`)}
                    </p>
                    {address && (
                      <p className="text-sm text-slate-600">{address}</p>
                    )}
                  </div>
                  <div className="col-start-2 flex flex-wrap gap-2 lg:col-start-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={t("addChildTo", { name })}
                      disabled={mutation.isPending}
                      onClick={() => openEditor("create", node)}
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
                      onClick={() => openEditor("rename", node)}
                    >
                      {t("rename")}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={t("deleteNode", { name })}
                      disabled={mutation.isPending}
                      onClick={() => openEditor("delete", node)}
                    >
                      {t("delete")}
                    </Button>
                  </div>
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
      {renderBranches(nodes)}
      {editor?.type === "create" && (
        <AddLayoutChildDialog
          node={editor.node}
          pending={mutation.isPending}
          error={error}
          onClose={closeEditor}
          onSave={(child) =>
            save({
              type: "create",
              body: { ...child, parentId: editor.node.id },
            })
          }
        />
      )}
      {editor?.type === "delete" && (
        <ConfirmDialog
          open
          title={t("confirmDelete", { name: editor.node.name })}
          description={t("deleteDescription")}
          confirmLabel={t("delete")}
          destructive
          pending={mutation.isPending}
          error={error}
          onCancel={closeEditor}
          onConfirm={() => save({ type: "delete", id: editor.node.id })}
        />
      )}
    </div>
  );
};
