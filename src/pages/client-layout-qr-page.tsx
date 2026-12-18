import { Link, useParams } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { LoadError } from "@/components/molecules/load-error";
import { useAuth } from "@/features/auth/auth-context";
import { useItemQrImages, useNodeItems } from "@/features/items/api/use-items";
import type { Item } from "@/features/items/item-model";
import { useLayoutPath } from "@/features/layout/api/use-layout";
import { layoutNodeId } from "@/features/layout/layout-model";

const LabelsLoading = () => {
  const { t } = useTranslation("layout");
  return (
    <p role="status" className="flex items-center gap-2 text-sm">
      <Spinner /> {t("items.loadingLabels")}
    </p>
  );
};

const ItemLabels = ({
  clientId,
  items,
  path,
}: {
  clientId: string;
  items: Item[];
  path: string;
}) => {
  const { t } = useTranslation("layout");
  const images = useItemQrImages(clientId, items);
  const grid = useRef<HTMLOListElement>(null);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState(false);
  const failed = images.filter((image) => image.isError);

  const print = async () => {
    const labels = grid.current;
    if (!labels || printing) return;
    setPrinting(true);
    setPrintError(false);
    try {
      await Promise.all(
        Array.from(labels.querySelectorAll("img"), (image) => image.decode()),
      );
      if (labels.isConnected) window.print();
    } catch {
      setPrintError(true);
    } finally {
      setPrinting(false);
    }
  };

  if (failed.length > 0) {
    return (
      <LoadError
        message={t("items.errors.loadLabels")}
        onRetry={() => failed.forEach((image) => void image.refetch())}
      />
    );
  }
  if (images.some((image) => !image.data)) return <LabelsLoading />;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Button loading={printing} onClick={() => void print()}>
          {t("items.print")}
        </Button>
        {printError && (
          <p role="alert" className="text-sm text-red-700">
            {t("items.errors.print")}
          </p>
        )}
      </div>
      <ol
        ref={grid}
        role="list"
        className="grid gap-3 sm:grid-cols-3 print:grid-cols-3 print:gap-[4mm] print:px-px"
      >
        {items.map((item, index) => (
          <li
            key={item.id}
            className="flex min-w-0 break-inside-avoid flex-col items-center gap-1 rounded-lg border border-slate-300 bg-white p-3 text-center print:rounded-none print:border-slate-400 print:p-[3mm]"
          >
            <img
              src={images[index].data}
              alt={t("items.qrImage", { name: item.name })}
              className="size-[32mm]"
            />
            <p className="w-full text-sm font-semibold wrap-anywhere print:text-[10pt]">
              {item.name}
            </p>
            <p className="w-full text-sm wrap-anywhere text-slate-700 print:text-[9pt] print:text-black">
              {path}
            </p>
          </li>
        ))}
      </ol>
    </>
  );
};

const NodeQrLabels = ({
  clientId,
  nodeId,
}: {
  clientId: string;
  nodeId: string;
}) => {
  const { t } = useTranslation("layout");
  const items = useNodeItems(clientId, nodeId);
  const path = useLayoutPath(clientId, nodeId);

  if (items.isError || path.isError) {
    return (
      <LoadError
        message={t("items.errors.loadLabels")}
        onRetry={() => {
          void items.refetch();
          void path.refetch();
        }}
      />
    );
  }
  if (items.isPending || path.isPending) return <LabelsLoading />;
  if (items.data.length === 0)
    return <p className="text-sm text-slate-600">{t("items.empty")}</p>;

  return (
    <ItemLabels
      clientId={clientId}
      items={items.data}
      path={path.data.map(({ name }) => name).join(" / ")}
    />
  );
};

export const ClientLayoutQrPage = () => {
  const { t } = useTranslation("layout");
  const { user } = useAuth();
  const { nodeId: routeId } = useParams({ from: "/client/layout/$nodeId/qr" });
  const nodeId = layoutNodeId.safeParse(routeId).data?.toLowerCase();

  return (
    <main className="item-labels mx-auto max-w-[210mm] space-y-4 p-4 text-slate-950 sm:p-6 print:m-0 print:max-w-none print:p-0">
      <header className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("items.qrLabels")}
        </h1>
        <Link
          to="/client/layout"
          search={{ nodeId }}
          className="rounded-sm text-sm font-medium text-blue-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-blue-700"
        >
          {t("items.backToLayout")}
        </Link>
      </header>
      {user?.orgId && nodeId ? (
        <NodeQrLabels
          key={user.orgId + ":" + nodeId}
          clientId={user.orgId}
          nodeId={nodeId}
        />
      ) : (
        <p role="alert" className="text-sm text-red-700">
          {t("items.errors.loadLabels")}
        </p>
      )}
    </main>
  );
};
