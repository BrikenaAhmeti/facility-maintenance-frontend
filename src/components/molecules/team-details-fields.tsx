import { useTranslation } from "react-i18next";
import type { TeamDetails, TeamOptions } from "@/features/people/people-model";

const mergeOptions = (options: TeamOptions["skills"], selected: string[]) => [
  ...options,
  ...selected
    .filter((code) => !options.some((option) => option.code === code))
    .map((code) => ({ code, name: code })),
];

export const TeamDetailsFields = ({
  details,
  options,
  onChange,
}: {
  details: TeamDetails;
  options: TeamOptions;
  onChange: (details: TeamDetails) => void;
}) => {
  const { t } = useTranslation("management");
  const fields = [
    { name: "cityCodes", label: t("fields.cities"), options: options.cities },
    { name: "skills", label: t("fields.skills"), options: options.skills },
  ] as const;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map(({ name, label, options }) => (
        <fieldset key={name} className="grid content-start gap-2">
          <legend className="mb-2 text-sm font-medium">{label}</legend>
          {name === "skills" && (
            <label className="flex gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={details.allSkills}
                onChange={(event) =>
                  onChange({
                    ...details,
                    allSkills: event.currentTarget.checked,
                  })
                }
              />
              {t("people.allSkills")}
            </label>
          )}
          {mergeOptions(options, details[name]).map(
            ({ code, name: option }) => (
              <label key={code} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={details[name].includes(code)}
                  disabled={name === "skills" && details.allSkills}
                  onChange={(event) =>
                    onChange({
                      ...details,
                      [name]: event.currentTarget.checked
                        ? [...details[name], code]
                        : details[name].filter((selected) => selected !== code),
                    })
                  }
                />
                {option}
              </label>
            ),
          )}
        </fieldset>
      ))}
    </div>
  );
};
