import { i18n } from "@/lib/i18n";

export class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type ApiErrorBody = {
  code?: unknown;
  message?: unknown;
  details?: unknown;
};

export async function apiClient<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const baseUrl: string = import.meta.env.VITE_API_URL ?? "";
  const url = `${baseUrl.trim().replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
  const headers = new Headers(options.headers);
  headers.set("Accept-Language", i18n.resolvedLanguage ?? i18n.language);

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  }).catch((error: unknown) => {
    if (options.signal?.aborted) throw error;

    throw new ApiError(0, "NETWORK_ERROR", i18n.t("api.networkError"));
  });

  let body: unknown;

  try {
    const text = await response.text();
    body = text ? JSON.parse(text) : undefined;
  } catch (error) {
    if (options.signal?.aborted) throw error;

    if (response.ok) {
      throw new ApiError(
        response.status,
        "INVALID_RESPONSE",
        i18n.t("api.invalidResponse"),
      );
    }
  }

  if (!response.ok) {
    const error =
      typeof body === "object" && body !== null ? (body as ApiErrorBody) : {};

    throw new ApiError(
      response.status,
      typeof error.code === "string" ? error.code : "HTTP_ERROR",
      typeof error.message === "string"
        ? error.message
        : i18n.t("api.requestFailed"),
      error.details,
    );
  }

  return body as T;
}
