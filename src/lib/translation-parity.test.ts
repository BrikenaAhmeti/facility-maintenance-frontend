import { expect, it } from "vitest";
import { i18n } from "@/lib/i18n";

const translations = {
  en: import.meta.glob("../locales/en/*.json", {
    eager: true,
    import: "default",
  }),
  sq: import.meta.glob("../locales/sq/*.json", {
    eager: true,
    import: "default",
  }),
};

const namespaces = Object.keys(translations.en)
  .map((path) => path.split("/").at(-1)!.slice(0, -5))
  .sort();

const keys = (value: unknown, prefix: string[] = []): string[] => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return [JSON.stringify(prefix)];
  }
  return Object.entries(value).flatMap(([key, child]) =>
    keys(child, [...prefix, key]),
  );
};

it("loads the same translation namespaces from English and Albanian", () => {
  expect(namespaces.length).toBeGreaterThan(0);
  expect(Object.keys(translations.sq).sort()).toEqual(
    namespaces.map((name) => `../locales/sq/${name}.json`).sort(),
  );
  for (const language of ["en", "sq"]) {
    expect(Object.keys(i18n.getDataByLanguage(language) ?? {}).sort()).toEqual(
      namespaces,
    );
  }
});

it.each(namespaces)(
  "keeps English and Albanian keys in sync for %s",
  (namespace) => {
    expect(
      keys(translations.sq[`../locales/sq/${namespace}.json`]).sort(),
    ).toEqual(keys(translations.en[`../locales/en/${namespace}.json`]).sort());
  },
);
