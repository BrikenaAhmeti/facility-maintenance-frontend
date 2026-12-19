import { useTranslation } from "react-i18next";
import {
  brandLogos,
  defaultBrandPalette,
  type BrandPalette,
} from "@/lib/brand";

export const BrandLogo = ({
  palette = defaultBrandPalette,
  className = "w-40",
  decorative = false,
}: {
  palette?: BrandPalette;
  className?: string;
  decorative?: boolean;
}) => {
  const { t } = useTranslation("common");

  return (
    <img
      src={brandLogos[palette]}
      alt={decorative ? "" : t("appName")}
      width={1051}
      height={313}
      className={`h-auto ${className}`}
    />
  );
};
