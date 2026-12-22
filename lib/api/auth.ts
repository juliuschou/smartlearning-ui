import { apiRequest, type ApiRequestOptions } from "./client";

export type LoginRequest = {
  email: string;
  password: string;
};

export type LoginResponse = {
  authenticated: true;
  csrfToken: string;
};

export type CsrfResponse = {
  csrfToken: string;
};

export type LoginSessionResponse = {
  authenticated: true;
  /** Session 權限快照中的角色代碼。 */
  roleCodes: string[];
  /** Session 權限快照中的權限代碼。 */
  permissionCodes: string[];
};

export type OwnProfile = {
  email: string;
  name: string;
  phone?: string | null;
};

export type UpdateOwnProfileRequest = {
  name?: string;
  phone?: string | null;
};

export type ChangeOwnPasswordRequest = {
  currentPassword: string;
  newPassword: string;
};

export type RequestPasswordResetRequest = {
  email: string;
};

export type RequestPasswordResetResponse = {
  message: string;
};

export type ResetPasswordRequest = {
  token: string;
  newPassword: string;
};

export type VerifyEmailRequest = {
  token: string;
};

/** Auth controller operations return raw JSON (or 204), not the API envelope. */
export function getCsrfToken(): Promise<CsrfResponse> {
  return apiRequest<CsrfResponse>("/auth/csrf", { responseFormat: "plain" });
}

async function apiRequestWithCsrf<T>(
  path: string,
  options: Omit<ApiRequestOptions, "csrfToken">,
): Promise<T> {
  const { csrfToken } = await getCsrfToken();
  return apiRequest<T>(path, { ...options, csrfToken });
}

export function login(body: LoginRequest): Promise<LoginResponse> {
  return apiRequestWithCsrf<LoginResponse>("/auth/login", {
    method: "POST",
    body,
    responseFormat: "plain",
  });
}

export function logout(): Promise<void> {
  return apiRequestWithCsrf<void>("/auth/logout", {
    method: "POST",
    responseFormat: "plain",
  });
}

export function getLoginSession(): Promise<LoginSessionResponse> {
  return apiRequest<LoginSessionResponse>("/auth/login-session", {
    responseFormat: "plain",
  });
}

export function getOwnProfile(): Promise<OwnProfile> {
  return apiRequest<OwnProfile>("/auth/me", { responseFormat: "plain" });
}

export function updateOwnProfile(
  body: UpdateOwnProfileRequest,
): Promise<OwnProfile> {
  return apiRequestWithCsrf<OwnProfile>("/auth/me/profile", {
    method: "POST",
    body,
    responseFormat: "plain",
  });
}

export function requestPasswordReset(
  body: RequestPasswordResetRequest,
): Promise<RequestPasswordResetResponse> {
  return apiRequestWithCsrf<RequestPasswordResetResponse>("/auth/password/forgot", {
    method: "POST",
    body,
    responseFormat: "plain",
  });
}

export function resetPassword(body: ResetPasswordRequest): Promise<void> {
  return apiRequestWithCsrf<void>("/auth/password/reset", {
    method: "POST",
    body,
    responseFormat: "plain",
  });
}

export function activateTeacherInvitation(body: ResetPasswordRequest): Promise<void> {
  return apiRequestWithCsrf<void>("/auth/invitation/activate", {
    method: "POST",
    body,
    responseFormat: "plain",
  });
}

export function verifyEmail(body: VerifyEmailRequest): Promise<void> {
  return apiRequestWithCsrf<void>("/auth/email/verify", {
    method: "POST",
    body,
    responseFormat: "plain",
  });
}

export function changeOwnPassword(
  body: ChangeOwnPasswordRequest,
): Promise<void> {
  return apiRequestWithCsrf<void>("/auth/password/change", {
    method: "POST",
    body,
    responseFormat: "plain",
  });
}
