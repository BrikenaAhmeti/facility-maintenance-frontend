import { z } from "zod";
import { roles } from "@/features/auth/roles";
import {
  ApiError,
  endSession,
  identityApi,
  readAccessToken,
  setAccessToken,
  withSessionCookie,
} from "@/lib/api-client";
import { i18n, languages } from "@/lib/i18n";

export const userSchema = z.object({
  userId: z.string(),
  orgId: z.string().nullable(),
  fullName: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  role: z.enum(roles),
  mode: z.enum(["self", "managed"]).nullable().optional(),
  permissions: z.array(z.literal("manage_maintenance")).optional(),
  skills: z.array(z.string()),
  unitIds: z.array(z.string()),
  language: z.enum(languages),
  active: z.literal(true),
});

export type CurrentUser = z.infer<typeof userSchema>;
export type Credentials = { email: string; password: string };
export type ProfileUpdate = Pick<
  CurrentUser,
  "fullName" | "phone" | "language"
>;

const post = <T>(path: string, body?: object) => {
  return identityApi<T>(path, {
    auth: false,
    method: "POST",
    ...(body && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
};

const patch = <T>(path: string, body: object) => {
  return identityApi<T>(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
};

const parseUser = (body: unknown) => {
  const user = userSchema.safeParse(body);
  if (!user.success) {
    throw new ApiError(200, "INVALID_RESPONSE", i18n.t("api.invalidResponse"));
  }
  return user.data;
};

export const login = (credentials: Credentials) => {
  return withSessionCookie(async () => {
    const body = await post<unknown>("auth/login", {
      ...credentials,
      client: "web",
    });
    setAccessToken(readAccessToken(body));
  });
};

export const logout = () => {
  return withSessionCookie(async () => {
    await post<void>("auth/logout");
    endSession();
  });
};

export const getCurrentUser = async (options?: {
  signal?: AbortSignal;
  retryUnauthorized?: boolean;
}) => {
  const body = await identityApi("users/me", {
    cache: "no-store",
    retryUnauthorized: false,
    ...options,
  });
  return parseUser(body);
};

export const updateProfile = async (profile: ProfileUpdate) => {
  return parseUser(await patch("users/me", profile));
};

export const changePassword = (body: {
  currentPassword: string;
  newPassword: string;
}) => {
  return patch<void>("users/me/password", body);
};

export const activateAccount = (body: { token: string; password: string }) => {
  return post<void>("auth/activate", body);
};

export const requestPasswordReset = (body: { email: string }) => {
  return post<void>("auth/forgot-password", body);
};

export const resetPassword = (body: Credentials & { code: string }) => {
  return post<void>("auth/reset-password", body);
};
