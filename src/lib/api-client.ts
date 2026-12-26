import type { ZodType } from "zod";
import {
  apiPrefix,
  notificationsSocketPath,
  serviceRoutes,
} from "@/lib/api-routes";
import { i18n } from "@/lib/i18n";

export class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    readonly retryAt?: number,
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
type ApiRequestOptions<T> = RequestInit & {
  auth?: boolean;
  retryUnauthorized?: boolean;
  readResponse?: (response: Response) => Promise<T>;
};
type Session = {
  accessToken: string | null;
  subject?: string;
  revision: number;
  refresh?: Promise<void>;
};
export type SessionEndReason = "suspended" | "expired" | undefined;

const serviceUrls = {
  identity: () => import.meta.env.VITE_IDENTITY_URL,
  property: () => import.meta.env.VITE_PROPERTY_URL,
  maintenance: () => import.meta.env.VITE_MAINTENANCE_URL,
  notifications: () => import.meta.env.VITE_NOTIFICATIONS_URL,
};

let session: Session = { accessToken: null, revision: 0 };
let cookieRequests: Promise<unknown> = Promise.resolve();
const sessionEnded = new Set<(reason: SessionEndReason) => void>();
const accessTokenListeners = new Set<() => void>();

const notifyAccessTokenChange = () => {
  for (const listener of accessTokenListeners) listener();
};

export const setAccessToken = (accessToken: string | null) => {
  session = { accessToken, subject: tokenSubject(accessToken), revision: 0 };
  notifyAccessTokenChange();
};

export const onAccessTokenChange = (listener: () => void) => {
  accessTokenListeners.add(listener);
  return () => {
    accessTokenListeners.delete(listener);
  };
};

export const accessTokenFor = (userId: string) =>
  session.subject === userId ? session.accessToken : null;

export const notificationsSocketUrl = () => {
  try {
    const base = new URL(
      serviceUrls.notifications()?.trim() || window.location.origin,
      window.location.origin,
    );
    if (base.protocol !== "http:" && base.protocol !== "https:") return;
    const url = new URL(notificationsSocketPath, base.origin);
    url.protocol = base.protocol === "https:" ? "wss:" : "ws:";
    return url.href;
  } catch {
    return;
  }
};

const stopSession = (reason?: SessionEndReason) => {
  setAccessToken(null);
  for (const listener of sessionEnded) listener(reason);
};

export const endSession = () => stopSession();

export const isOrganizationSuspended = (error: unknown) =>
  error instanceof ApiError &&
  error.statusCode === 403 &&
  error.code === "AUTH_ORGANIZATION_SUSPENDED";

export const onSessionEnded = (
  listener: (reason: SessionEndReason) => void,
) => {
  sessionEnded.add(listener);
  return () => {
    sessionEnded.delete(listener);
  };
};

export const withSessionCookie = <T>(operation: () => Promise<T>) => {
  const request = cookieRequests.then(
    () =>
      navigator.locks?.request("facility-maintenance.session", operation) ??
      operation(),
  );
  cookieRequests = request.catch(() => undefined);
  return request;
};

export const readAccessToken = (body: unknown) => {
  if (
    typeof body === "object" &&
    body !== null &&
    "accessToken" in body &&
    typeof body.accessToken === "string" &&
    body.accessToken.trim()
  ) {
    return body.accessToken.trim();
  }
  throw new ApiError(200, "INVALID_RESPONSE", i18n.t("api.invalidResponse"));
};

const tokenClaims = (
  token: string | null,
): Record<string, unknown> | undefined => {
  const payload = token?.split(".")[1];
  if (!payload) return;

  try {
    const claims: unknown = JSON.parse(
      atob(payload.replace(/-/g, "+").replace(/_/g, "/")),
    );
    if (
      typeof claims === "object" &&
      claims !== null &&
      !Array.isArray(claims)
    ) {
      return claims as Record<string, unknown>;
    }
  } catch {
    return;
  }
};

const tokenSubject = (token: string | null) => {
  const subject = tokenClaims(token)?.sub;
  return typeof subject === "string" ? subject : undefined;
};

export const sessionMaintenanceMode = () => {
  const mode = tokenClaims(session.accessToken)?.mode;
  return mode === "self" || mode === "managed" ? mode : null;
};

const createRequest = (
  service: Service,
  path: string,
  options: RequestInit,
) => {
  const fallback = import.meta.env.DEV
    ? serviceRoutes[service].path
    : import.meta.env.VITE_API_URL?.trim() || apiPrefix;
  const baseUrl = serviceUrls[service]()?.trim() || fallback;
  const url = new URL(
    `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`,
    window.location.origin,
  );
  return new Request(url, { ...options, credentials: "include" });
};

const retryDeadline = (headers: Headers) => {
  const value = headers.get("Retry-After");
  if (!value) return;

  const deadline = /^\d+$/.test(value)
    ? Date.now() + Number(value) * 1_000
    : Date.parse(value);
  return Number.isSafeInteger(deadline) ? deadline : undefined;
};

const sendRequest = async <T>(
  request: Request,
  readResponse?: ApiRequestOptions<T>["readResponse"],
): Promise<T> => {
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
    if (response.ok && readResponse) return await readResponse(response);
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
      retryDeadline(response.headers),
    );
  }

  return body as T;
};

const refreshSession = (current: Session) => {
  current.refresh ??= withSessionCookie(async () => {
    if (current !== session) return;

    const token = readAccessToken(
      await sendRequest<unknown>(
        createRequest("identity", "auth/refresh", { method: "POST" }),
      ),
    );
    const subject = tokenSubject(token);
    if (current.subject && current.subject !== subject) {
      throw new ApiError(
        401,
        "AUTH_SESSION_CHANGED",
        i18n.t("api.requestFailed"),
      );
    }
    current.accessToken = token;
    current.subject = subject;
    if (current === session) notifyAccessTokenChange();
  })
    .catch((error: unknown) => {
      if (current === session) {
        const hadSession = current.accessToken !== null;
        current.accessToken = null;
        if (
          error instanceof ApiError &&
          [401, 403].includes(error.statusCode)
        ) {
          stopSession(
            isOrganizationSuspended(error)
              ? "suspended"
              : hadSession
                ? "expired"
                : undefined,
          );
        } else {
          notifyAccessTokenChange();
        }
      }
      throw error;
    })
    .finally(() => {
      current.revision += 1;
      current.refresh = undefined;
    });
  return current.refresh;
};

export const restoreAccessToken = () => {
  return refreshSession(session);
};

const waitForRefresh = (current: Session, signal: AbortSignal) => {
  signal.throwIfAborted();
  const refresh = refreshSession(current);

  return new Promise<void>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    void refresh.then(resolve, reject).finally(() => {
      signal.removeEventListener("abort", abort);
    });
  });
};

const createApiClient = (service: Service) => {
  const request = async <T = unknown>(
    path: string,
    {
      auth = true,
      retryUnauthorized = true,
      readResponse,
      ...options
    }: ApiRequestOptions<T> = {},
  ): Promise<T> => {
    const current = session;
    const { accessToken, revision } = current;
    const request = createRequest(service, path, options);
    if (auth && accessToken)
      request.headers.set("Authorization", `Bearer ${accessToken}`);
    const retry = auth && retryUnauthorized ? request.clone() : undefined;
    const send = async (outgoing: Request) => {
      try {
        const result = await sendRequest(outgoing, readResponse);
        if (auth && current !== session) {
          throw new ApiError(
            401,
            "AUTH_SESSION_CHANGED",
            i18n.t("api.requestFailed"),
          );
        }
        return result;
      } catch (error) {
        if (auth && current === session && isOrganizationSuspended(error)) {
          stopSession("suspended");
        }
        throw error;
      }
    };

    try {
      return await send(request);
    } catch (error) {
      if (
        !retry ||
        !(error instanceof ApiError) ||
        error.statusCode !== 401 ||
        current !== session
      ) {
        throw error;
      }

      if (revision === current.revision) {
        try {
          await waitForRefresh(current, request.signal);
        } catch {
          request.signal.throwIfAborted();
          throw error;
        }
      }
      if (current !== session || !current.accessToken) throw error;

      retry.headers.set("Authorization", `Bearer ${current.accessToken}`);
      return await send(retry);
    } finally {
      if (retry && !retry.bodyUsed)
        void retry.body?.cancel().catch(() => undefined);
    }
  };
  return request;
};

export const identityApi = createApiClient("identity");
export const propertyApi = createApiClient("property");
export const maintenanceApi = createApiClient("maintenance");
export const notificationsApi = createApiClient("notifications");

export const identityJson = (
  path: string,
  method: "POST" | "PATCH",
  body?: object,
) => {
  return identityApi(path, {
    method,
    ...(body && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
};

export const parseApiResponse = <T>(
  schema: ZodType<T>,
  body: unknown,
  status = 200,
) => {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ApiError(
      status,
      "INVALID_RESPONSE",
      i18n.t("api.invalidResponse"),
    );
  }
  return result.data;
};
