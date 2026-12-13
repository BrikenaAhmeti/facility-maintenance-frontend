import { useState, type ChangeEvent } from "react";
import type { ZodType } from "zod";

export type FormControl = {
  name: string;
  value: string;
  error?: string;
  onChange: (
    event: ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) => void;
  onBlur: () => void;
};

export const useFormValidation = <
  Values extends Record<string, string>,
  Schema extends ZodType,
>(
  schema: Schema,
  initialValues: Values,
) => {
  type Field = Extract<keyof Values, string>;

  const [values, setValues] = useState(initialValues);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const result = schema.safeParse(values);

  const field = (name: Field): FormControl => {
    const issue = result.error?.issues.find(({ path }) => path[0] === name);

    return {
      name,
      value: values[name],
      error: touched[name] || submitted ? issue?.message : undefined,
      onChange(
        event: ChangeEvent<
          HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >,
      ) {
        const { value } = event.currentTarget;
        setValues((previous) => ({ ...previous, [name]: value }));
      },
      onBlur() {
        setTouched((previous) => ({ ...previous, [name]: true }));
      },
    };
  };

  const validate = () => {
    setSubmitted(true);
    return result;
  };

  const reset = (nextValues: Values) => {
    setValues(nextValues);
    setTouched({});
    setSubmitted(false);
  };

  return { values, field, validate, reset };
};
