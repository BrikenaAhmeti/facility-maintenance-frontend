import { useId, type ComponentProps } from "react";
import { FormField } from "@/components/molecules/form-field";
import type { Client } from "@/features/clients/client-model";

export const ClientIdField = ({
  clients,
  ...field
}: ComponentProps<typeof FormField> & {
  clients: readonly Pick<Client, "id" | "name">[];
}) => {
  const optionsId = useId();
  return (
    <>
      <FormField {...field} list={clients.length ? optionsId : undefined} />
      {clients.length > 0 && (
        <datalist id={optionsId}>
          {clients.map(({ id, name }) => (
            <option key={id} value={id} label={name} />
          ))}
        </datalist>
      )}
    </>
  );
};
