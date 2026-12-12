import { apiPrefix, serviceRoutes } from "@/lib/api-routes";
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

type Service = keyof typeof serviceRoutes;
type ApiRequestOptions = RequestInit & { auth?: boolean };
type Session = {
  accessToken: string | null;
  revision: number;
  refresh?: Promise<void>;
};

const serviceUrls = {
  identity: () => import.meta.env.VITE_IDENTITY_URL,
  property: () => import.meta.env.VITE_PROPERTY_URL,
  maintenance: () => import.meta.env.VITE_MAINTENANCE_URL,
  notifications: () => import.meta.env.VITE_NOTIFICATIONS_URL,
};

let session: Session = { accessToken: null, revision: 0 };

export function setAccessToken(accessToken: string | null) {
  session = { accessToken, revision: 0 };
}

function createRequest(service: Service, path: string, options: RequestInit) {
  const fallback = import.meta.env.DEV
    ? serviceRoutes[service].path
    : import.meta.env.VITE_API_URL?.trim() || apiPrefix;
  const baseUrl = serviceUrls[service]()?.trim() || fallback;
  const url = new URL(
    `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`,
    window.location.origin,
  );
  return new Request(url, { ...options, credentials: "include" });
}

async function sendRequest<T>(request: Request): Promise<T> {
  request.headers.set(
    "Accept-Language",
    i18n.resolvedLanguage ?? i18n.language,
  );

  const response = await fetch(request).catch((error: unknown) => {
    if (request.signal.aborted) throw error;

    throw new ApiError(0, "NETWORK_ERROR", i18n.t("api.networkError"));
  });

  let body: unknown;

  try {
    const text = await response.text();
    body = text ? JSON.parse(text) : undefined;
  } catch (error) {
    if (request.signal.aborted) throw error;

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

async function refreshSession(current: Session) {
  try {
    const body = await sendRequest<unknown>(
      createRequest("identity", "auth/refresh", { method: "POST" }),
    );
    current.accessToken =
      typeof body === "object" &&
      body !== null &&
      "accessToken" in body &&
      typeof body.accessToken === "string"
        ? body.accessToken.trim() || null
        : null;
  } catch {
    current.accessToken = null;
  }
}

function waitForRefresh(current: Session, signal: AbortSignal) {
  signal.throwIfAborted();
  const refresh = (current.refresh ??= refreshSession(current).finally(() => {
    current.revision += 1;
    current.refresh = undefined;
  }));

  return new Promise<void>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    void refresh.then(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    });
  });
}

function createApiClient(service: Service) {
  return async function request<T = unknown>(
    path: string,
    { auth = true, ...options }: ApiRequestOptions = {},
  ): Promise<T> {
    const current = session;
    const { accessToken, revision } = current;
    const request = createRequest(service, path, options);
    if (auth && accessToken)
      request.headers.set("Authorization", `Bearer ${accessToken}`);
    const retry = auth ? request.clone() : undefined;

    try {
      return await sendRequest<T>(request);
    } catch (error) {
      if (
        !retry ||
        !(error instanceof ApiError) ||
        error.statusCode !== 401 ||
        current !== session
      ) {
        throw error;
      }

      if (revision === current.revision)
        await waitForRefresh(current, request.signal);
      if (current !== session || !current.accessToken) throw error;

      retry.headers.set("Authorization", `Bearer ${current.accessToken}`);
      return await sendRequest<T>(retry);
    } finally {
      if (retry && !retry.bodyUsed)
        void retry.body?.cancel().catch(() => undefined);
    }
  };
}

export const identityApi = createApiClient("identity");
export const propertyApi = createApiClient("property");
export const maintenanceApi = createApiClient("maintenance");
export const notificationsApi = createApiClient("notifications");
