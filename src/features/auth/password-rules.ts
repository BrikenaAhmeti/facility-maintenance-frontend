export const passwordMinLength = 15;
export const passwordMaxLength = 128;

export function checkPassword(password: string) {
  const length = Array.from(password).length;
  return {
    validLength: length >= passwordMinLength && length <= passwordMaxLength,
    nonWhitespace: /\S/u.test(password),
  };
}
