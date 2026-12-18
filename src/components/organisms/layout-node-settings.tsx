import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Dialog } from "@/components/molecules/dialog";
import { UnitResidents } from "@/components/organisms/unit-residents";
import type { LayoutNode } from "@/features/layout/layout-model";
import { useIsUpdatingUserUnits } from "@/features/people/api/use-people";

type LayoutNodeSettingsProps = {
  clientId: string;
  node: LayoutNode;
  inheritedCoverage: boolean;
  pending: boolean;
  error?: string;
  onClose: () => void;
  onUnitChange: (isUnit: boolean) => void;
  onCoverageChange: (covered: boolean | null) => void;
};

const coverageChoices = [null, true, false] as const;

export const LayoutNodeSettings = ({
  clientId,
  node,
  inheritedCoverage,
  pending,
  error,
  onClose,
  onUnitChange,
  onCoverageChange,
}: LayoutNodeSettingsProps) => {
  const { t } = useTranslation("layout");
  const coverageId = useId();
  const updatingResidents = useIsUpdatingUserUnits(clientId);
  const busy = pending || updatingResidents;
  const coverageLabel = (covered: boolean) =>
    t(covered ? "coverage.covered" : "coverage.uncovered");

  return (
    <Dialog
      open
      placement="right"
      title={t("nodeSettings", { name: node.name })}
      dismissible={!busy}
      onClose={onClose}
    >
      <div className="space-y-4">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={node.isUnit}
            disabled={busy}
            onChange={(event) => onUnitChange(event.currentTarget.checked)}
            className="size-4 accent-blue-700"
          />
          {t("unit")}
        </label>
        <fieldset disabled={busy} className="flex flex-wrap gap-2">
          <legend className="mb-2 text-sm font-medium">
            {t("coverage.label")}
          </legend>
          {coverageChoices.map((covered) => (
            <label
              key={String(covered)}
              className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm has-checked:border-blue-700 has-checked:bg-blue-50"
            >
              <input
                type="radio"
                name={coverageId}
                checked={node.covered === covered}
                onChange={() => onCoverageChange(covered)}
                className="accent-blue-700"
              />
              {covered === null
                ? t("coverage.inherit", {
                    coverage: coverageLabel(inheritedCoverage),
                  })
                : coverageLabel(covered)}
            </label>
          ))}
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        {node.isUnit && (
          <UnitResidents clientId={clientId} unitId={node.id} disabled={busy} />
        )}
      </div>
    </Dialog>
  );
};
