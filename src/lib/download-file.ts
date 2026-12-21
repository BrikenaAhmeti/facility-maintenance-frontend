export const readDownload = (type: string) => (response: Response) => {
  const mimeType = response.headers
    .get("Content-Type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (mimeType !== type) throw new Error("Unexpected download content type");
  return response.blob();
};

export const downloadFile = (file: Blob, name: string) => {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
};
