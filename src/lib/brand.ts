import charcoalAndTerracotta from "@/assets/brand/domuscare-charcoal-and-terracotta.svg";
import midnightAndBrass from "@/assets/brand/domuscare-midnight-and-brass.svg";
import oliveAndGold from "@/assets/brand/domuscare-olive-and-gold.svg";
import oxbloodAndSand from "@/assets/brand/domuscare-oxblood-and-sand.svg";

export const defaultBrandPalette = "olive-and-gold";

export const brandPalettes = [
  defaultBrandPalette,
  "oxblood-and-sand",
  "midnight-and-brass",
  "charcoal-and-terracotta",
] as const;

export type BrandPalette = (typeof brandPalettes)[number];

export const brandLogos: Record<BrandPalette, string> = {
  "olive-and-gold": oliveAndGold,
  "oxblood-and-sand": oxbloodAndSand,
  "midnight-and-brass": midnightAndBrass,
  "charcoal-and-terracotta": charcoalAndTerracotta,
};
